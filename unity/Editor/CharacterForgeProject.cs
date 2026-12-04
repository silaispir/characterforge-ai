using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

// Individual sprites work without an atlas slicing or 2D animation package.
public sealed class CharacterForgeProject : AssetPostprocessor
{
    [Serializable] private sealed class Clip { public string id,name,trigger; public bool loop; public int fps; public string[] frames; }
    [Serializable] private sealed class Settings { public int schemaVersion,pixelsPerUnit,fps; public string name,style; public float pivotX,pivotY; public Clip[] clips; }
    private void OnPreprocessTexture()
    {
        if(!assetPath.StartsWith("Assets/CharacterForge/Projects/",StringComparison.Ordinal)||!assetPath.Contains("/Animations/")||!assetPath.EndsWith(".png",StringComparison.Ordinal))return;
        var folder=assetPath.Substring(0,assetPath.IndexOf("/Animations/",StringComparison.Ordinal));var file=folder+"/project-character.json";if(!File.Exists(file))return;
        var s=JsonUtility.FromJson<Settings>(File.ReadAllText(file));if(s==null||s.schemaVersion!=1)return;
        var t=(TextureImporter)assetImporter;t.textureType=TextureImporterType.Sprite;t.spriteImportMode=SpriteImportMode.Single;t.spritePixelsPerUnit=Mathf.Clamp(s.pixelsPerUnit,8,1024);
        t.alphaIsTransparency=true;t.mipmapEnabled=false;t.npotScale=TextureImporterNPOTScale.None;t.textureCompression=TextureImporterCompression.Uncompressed;t.maxTextureSize=4096;t.filterMode=s.style=="pixel"?FilterMode.Point:FilterMode.Bilinear;
        var settings=new TextureImporterSettings();t.ReadTextureSettings(settings);settings.spriteAlignment=(int)SpriteAlignment.Custom;settings.spritePivot=new Vector2(s.pivotX,s.pivotY);settings.spriteMeshType=SpriteMeshType.FullRect;t.SetTextureSettings(settings);
    }
    [MenuItem("Tools/CharacterForge/Build project characters")]
    public static void BuildAll()
    {
        const string root="Assets/CharacterForge/Projects";if(!Directory.Exists(root))return;
        foreach(var file in Directory.GetFiles(root,"project-character.json",SearchOption.AllDirectories)){
            try{Build(file.Replace('\\','/'));}catch(Exception e){Debug.LogError("CharacterForge project: "+file+"\n"+e);}
        }AssetDatabase.SaveAssets();
    }
    private static void Build(string file)
    {
        var s=JsonUtility.FromJson<Settings>(File.ReadAllText(file));if(s==null||s.schemaVersion!=1||s.clips==null||s.clips.Length==0)throw new InvalidDataException("Invalid character metadata");
        var folder=Path.GetDirectoryName(file).Replace('\\','/');var target=AssetDatabase.GenerateUniqueAssetPath(folder+"/GeneratedProject");AssetDatabase.CreateFolder(folder,Path.GetFileName(target));
        var controller=AnimatorController.CreateAnimatorControllerAtPath(target+"/Character.controller");var machine=controller.layers[0].stateMachine;
        var states=new AnimatorState[s.clips.Length];Sprite first=null;int idle=Array.FindIndex(s.clips,c=>c.id=="idle");if(idle<0)idle=0;
        for(int i=0;i<s.clips.Length;i++){
            var item=s.clips[i];if(item.frames==null||item.frames.Length<2)throw new InvalidDataException("Frames missing");
            var sprites=item.frames.Select(frame=>{var path=folder+"/"+frame;AssetDatabase.ImportAsset(path,ImportAssetOptions.ForceUpdate);var sprite=AssetDatabase.LoadAssetAtPath<Sprite>(path);if(sprite==null)throw new InvalidDataException("Sprite missing: "+path);return sprite;}).ToArray();
            int fps=Mathf.Clamp(item.fps>0?item.fps:s.fps,1,24);if(i==idle)first=sprites[0];var clip=new AnimationClip{name=item.name,frameRate=fps};var keys=new ObjectReferenceKeyframe[sprites.Length+1];
            for(int k=0;k<sprites.Length;k++)keys[k]=new ObjectReferenceKeyframe{time=(float)k/fps,value=sprites[k]};keys[sprites.Length]=new ObjectReferenceKeyframe{time=(float)sprites.Length/fps,value=item.loop?sprites[0]:sprites[sprites.Length-1]};
            AnimationUtility.SetObjectReferenceCurve(clip,new EditorCurveBinding{path="",type=typeof(SpriteRenderer),propertyName="m_Sprite"},keys);var cs=AnimationUtility.GetAnimationClipSettings(clip);cs.loopTime=item.loop;AnimationUtility.SetAnimationClipSettings(clip,cs);AssetDatabase.CreateAsset(clip,target+"/"+item.id+".anim");
            states[i]=machine.AddState(item.id);states[i].motion=clip;
        }
        machine.defaultState=states[idle];
        for(int i=0;i<states.Length;i++){
            var item=s.clips[i];controller.AddParameter(item.trigger,AnimatorControllerParameterType.Trigger);var enter=machine.AddAnyStateTransition(states[i]);enter.canTransitionToSelf=false;enter.hasExitTime=false;enter.duration=0;enter.AddCondition(AnimatorConditionMode.If,0,item.trigger);
            if(!item.loop&&i!=idle&&item.id!="death"&&item.id!="die"){var exit=states[i].AddTransition(states[idle]);exit.hasExitTime=true;exit.exitTime=1;exit.duration=0;}
        }
        EditorUtility.SetDirty(controller);var go=new GameObject(s.name);
        try{go.AddComponent<SpriteRenderer>().sprite=first;go.AddComponent<Animator>().runtimeAnimatorController=controller;PrefabUtility.SaveAsPrefabAsset(go,target+"/Character.prefab");Debug.Log("CharacterForge project: created "+target+"/Character.prefab");}finally{UnityEngine.Object.DestroyImmediate(go);}
    }
}
