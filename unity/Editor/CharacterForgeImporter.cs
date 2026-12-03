using System;
using System.IO;
using UnityEditor;
using UnityEngine;

// Install once in Assets/CharacterForge/Editor. Unity Editor only.
public sealed class CharacterForgeImporter : AssetPostprocessor
{
    [Serializable]
    private sealed class ImportSettings
    {
        public int schemaVersion;
        public int pixelsPerUnit;
        public string pivot;
        public string style;
        public float pivotX;
        public float pivotY;
    }

    private void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith("Assets/CharacterForge/Characters/", StringComparison.Ordinal)
            || !assetPath.EndsWith("/Character.png", StringComparison.Ordinal)) return;
        var settingsPath = Path.Combine(Path.GetDirectoryName(assetPath) ?? "", "characterforge.json");
        if (!File.Exists(settingsPath)) return;
        ImportSettings settings;
        try { settings = JsonUtility.FromJson<ImportSettings>(File.ReadAllText(settingsPath)); }
        catch (Exception e) { Debug.LogWarning("CharacterForge: " + e.Message); return; }
        if (settings == null || settings.schemaVersion != 1) return;
        var importer = (TextureImporter)assetImporter;
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Single;
        importer.spritePixelsPerUnit = Mathf.Clamp(settings.pixelsPerUnit, 8, 1024);
        importer.alphaIsTransparency = true;
        importer.mipmapEnabled = false;
        importer.npotScale = TextureImporterNPOTScale.None;
        importer.textureCompression = TextureImporterCompression.Uncompressed;
        importer.filterMode = settings.style == "pixel" ? FilterMode.Point : FilterMode.Bilinear;
        importer.wrapMode = TextureWrapMode.Clamp;
        importer.maxTextureSize = 2048;
        var textureSettings = new TextureImporterSettings();
        importer.ReadTextureSettings(textureSettings);
        textureSettings.spriteAlignment = (int)SpriteAlignment.Custom;
        textureSettings.spriteMeshType = SpriteMeshType.FullRect;
        textureSettings.spritePivot = settings.pivot == "character"
            ? new Vector2(Mathf.Clamp01(settings.pivotX), Mathf.Clamp01(settings.pivotY))
            : settings.pivot == "bottom" ? new Vector2(.5f, 0f) : new Vector2(.5f, .5f);
        importer.SetTextureSettings(textureSettings);
    }

    [MenuItem("Tools/CharacterForge/Reimport characters")]
    public static void ReimportCharacters()
    {
        var guids = AssetDatabase.FindAssets("t:Texture2D", new[] { "Assets/CharacterForge/Characters" });
        foreach (var guid in guids)
            AssetDatabase.ImportAsset(AssetDatabase.GUIDToAssetPath(guid), ImportAssetOptions.ForceUpdate);
    }

    [MenuItem("Tools/CharacterForge/Create prefab from selected sprite")]
    public static void CreatePrefab()
    {
        var path = AssetDatabase.GetAssetPath(Selection.activeObject);
        var sprite = AssetDatabase.LoadAssetAtPath<Sprite>(path);
        if (sprite == null) { EditorUtility.DisplayDialog("CharacterForge", "Select a Character.png sprite first.", "OK"); return; }
        var go = new GameObject(Path.GetFileName(Path.GetDirectoryName(path)));
        try
        {
            go.AddComponent<SpriteRenderer>().sprite = sprite;
            var target = AssetDatabase.GenerateUniqueAssetPath(Path.ChangeExtension(path, ".prefab"));
            PrefabUtility.SaveAsPrefabAsset(go, target);
            AssetDatabase.SaveAssets();
            EditorGUIUtility.PingObject(AssetDatabase.LoadAssetAtPath<GameObject>(target));
        }
        finally { UnityEngine.Object.DestroyImmediate(go); }
    }
}
