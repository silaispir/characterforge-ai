using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

// Uses individual frame sprites, avoiding package-dependent atlas slicing APIs.
public sealed class CharacterForgeAnimation : AssetPostprocessor
{
    [Serializable] private sealed class Clip { public string id; public bool loop; public string[] frames; }
    [Serializable] private sealed class Settings
    {
        public int schemaVersion, pixelsPerUnit, frameSize, frameCount, fps;
        public string style, name;
        public float pivotX, pivotY;
        public Clip[] clips;
    }
    private void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith("Assets/CharacterForge/Characters/", StringComparison.Ordinal)
            || !assetPath.Contains("/Animations/") || !Path.GetFileName(assetPath).StartsWith("Frame_", StringComparison.Ordinal)
            || !assetPath.EndsWith(".png", StringComparison.Ordinal)) return;
        var folder = assetPath.Substring(0, assetPath.IndexOf("/Animations/", StringComparison.Ordinal));
        var settingsPath = folder + "/animation-set.json";
        if (!File.Exists(settingsPath)) return;
        var settings = JsonUtility.FromJson<Settings>(File.ReadAllText(settingsPath));
        if (settings == null || settings.schemaVersion != 1) return;
        var importer = (TextureImporter)assetImporter;
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Single;
        importer.spritePixelsPerUnit = Mathf.Clamp(settings.pixelsPerUnit, 8, 1024);
        importer.alphaIsTransparency = true;
        importer.mipmapEnabled = false;
        importer.npotScale = TextureImporterNPOTScale.None;
        importer.textureCompression = TextureImporterCompression.Uncompressed;
        importer.wrapMode = TextureWrapMode.Clamp;
        importer.filterMode = settings.style == "pixel" ? FilterMode.Point : FilterMode.Bilinear;
        importer.maxTextureSize = 2048;
        var textureSettings = new TextureImporterSettings();
        importer.ReadTextureSettings(textureSettings);
        textureSettings.spriteAlignment = (int)SpriteAlignment.Custom;
        textureSettings.spritePivot = new Vector2(settings.pivotX, settings.pivotY);
        textureSettings.spriteMeshType = SpriteMeshType.FullRect;
        importer.SetTextureSettings(textureSettings);
    }

    [MenuItem("Tools/CharacterForge/Build animation prefabs")]
    public static void BuildAll()
    {
        const string root = "Assets/CharacterForge/Characters";
        if (!Directory.Exists(root)) return;
        foreach (var file in Directory.GetFiles(root, "animation-set.json", SearchOption.AllDirectories))
        {
            try { Build(file.Replace('\\', '/')); }
            catch (Exception e) { Debug.LogError("CharacterForge animation: " + file + "\n" + e); }
        }
        AssetDatabase.SaveAssets();
    }
    private static void Build(string file)
    {
        var settings = JsonUtility.FromJson<Settings>(File.ReadAllText(file));
        if (settings == null || settings.schemaVersion != 1 || settings.clips == null || settings.fps < 1) return;
        var folder = Path.GetDirectoryName(file).Replace('\\', '/');
        var target = AssetDatabase.GenerateUniqueAssetPath(folder + "/GeneratedAnimation");
        AssetDatabase.CreateFolder(folder, Path.GetFileName(target));
        var controller = AnimatorController.CreateAnimatorControllerAtPath(target + "/Character.controller");
        var machine = controller.layers[0].stateMachine;
        AnimatorState idle = null, walk = null, jump = null, cast = null;
        Sprite first = null;
        foreach (var item in settings.clips)
        {
            if (item.frames == null || item.frames.Length < 2) throw new InvalidDataException("Missing frames");
            var sprites = item.frames.Select(frame => {
                var path = folder + "/" + frame;
                AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
                var sprite = AssetDatabase.LoadAssetAtPath<Sprite>(path);
                if (sprite == null) throw new InvalidDataException("Missing sprite: " + path);
                return sprite;
            }).ToArray();
            if (first == null) first = sprites[0];
            var clip = new AnimationClip { frameRate = settings.fps, name = item.id };
            var keys = new ObjectReferenceKeyframe[sprites.Length + 1];
            for (int i = 0; i < sprites.Length; i++) keys[i] = new ObjectReferenceKeyframe { time = (float)i / settings.fps, value = sprites[i] };
            keys[sprites.Length] = new ObjectReferenceKeyframe { time = (float)sprites.Length / settings.fps, value = item.loop ? sprites[0] : sprites[sprites.Length - 1] };
            AnimationUtility.SetObjectReferenceCurve(clip, new EditorCurveBinding { path = "", type = typeof(SpriteRenderer), propertyName = "m_Sprite" }, keys);
            var clipSettings = AnimationUtility.GetAnimationClipSettings(clip);
            clipSettings.loopTime = item.loop;
            AnimationUtility.SetAnimationClipSettings(clip, clipSettings);
            AssetDatabase.CreateAsset(clip, target + "/" + item.id + ".anim");
            var state = machine.AddState(item.id); state.motion = clip;
            if (item.id == "idle") idle = state;
            if (item.id == "walk") walk = state;
            if (item.id == "jump") jump = state;
            if (item.id == "cast") cast = state;
        }
        if (idle == null || walk == null || jump == null) throw new InvalidDataException("Idle, walk and jump are required");
        machine.defaultState = idle;
        controller.AddParameter("Speed", AnimatorControllerParameterType.Float);
        controller.AddParameter("Jump", AnimatorControllerParameterType.Trigger);
        var walking = idle.AddTransition(walk); walking.hasExitTime = false; walking.duration = 0; walking.AddCondition(AnimatorConditionMode.Greater, .1f, "Speed");
        var stopping = walk.AddTransition(idle); stopping.hasExitTime = false; stopping.duration = 0; stopping.AddCondition(AnimatorConditionMode.Less, .1f, "Speed");
        var jumping = machine.AddAnyStateTransition(jump); jumping.canTransitionToSelf = false; jumping.hasExitTime = false; jumping.duration = 0; jumping.AddCondition(AnimatorConditionMode.If, 0, "Jump");
        var landing = jump.AddTransition(idle); landing.hasExitTime = true; landing.exitTime = 1; landing.duration = 0;
        if (cast != null) {
            controller.AddParameter("Cast", AnimatorControllerParameterType.Trigger);
            var casting = machine.AddAnyStateTransition(cast); casting.canTransitionToSelf = false; casting.hasExitTime = false; casting.duration = 0; casting.AddCondition(AnimatorConditionMode.If, 0, "Cast");
            var recover = cast.AddTransition(idle); recover.hasExitTime = true; recover.exitTime = 1; recover.duration = 0;
        }
        EditorUtility.SetDirty(controller);
        var go = new GameObject(settings.name ?? "Character");
        try {
            go.AddComponent<SpriteRenderer>().sprite = first;
            go.AddComponent<Animator>().runtimeAnimatorController = controller;
            PrefabUtility.SaveAsPrefabAsset(go, target + "/Animated.prefab");
            Debug.Log("CharacterForge: created " + target + "/Animated.prefab");
        } finally { UnityEngine.Object.DestroyImmediate(go); }
    }
}
