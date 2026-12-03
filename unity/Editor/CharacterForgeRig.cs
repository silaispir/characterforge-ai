using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

// Editable visible-pixel cutout rig. No package-dependent 2D skinning APIs.
public sealed class CharacterForgeRig : AssetPostprocessor
{
    [Serializable] private sealed class Layer { public string id,path; public int bone,parent; public int[] rect; public float[] pivot; }
    [Serializable] private sealed class Rig { public int schemaVersion,width,height,pixelsPerUnit; public string name,style,direction; public int[] bounds; public Layer[] layers; }
    private static readonly string[] Names={"head","body","leftUpperArm","leftForearm","rightUpperArm","rightForearm","leftThigh","leftShin","rightThigh","rightShin"};
    private static readonly int[] Parents={1,-1,1,2,1,4,1,6,1,8};
    private void OnPreprocessTexture()
    {
        if(!assetPath.StartsWith("Assets/CharacterForge/Characters/",StringComparison.Ordinal)||!assetPath.Contains("/CharacterSet/")||!assetPath.Contains("/Layers/")||!assetPath.EndsWith(".png",StringComparison.Ordinal))return;
        var folder=assetPath.Substring(0,assetPath.IndexOf("/Layers/",StringComparison.Ordinal));
        var path=folder+"/rig.json";if(!File.Exists(path))return;
        var rig=JsonUtility.FromJson<Rig>(File.ReadAllText(path));if(rig==null||rig.schemaVersion!=1)return;
        var t=(TextureImporter)assetImporter;t.textureType=TextureImporterType.Sprite;t.spriteImportMode=SpriteImportMode.Single;
        t.spritePixelsPerUnit=Mathf.Clamp(rig.pixelsPerUnit,8,1024);t.alphaIsTransparency=true;t.mipmapEnabled=false;
        t.npotScale=TextureImporterNPOTScale.None;t.textureCompression=TextureImporterCompression.Uncompressed;
        t.filterMode=rig.style=="pixel"?FilterMode.Point:FilterMode.Bilinear;t.maxTextureSize=4096;
        var s=new TextureImporterSettings();t.ReadTextureSettings(s);s.spriteAlignment=(int)SpriteAlignment.Center;s.spriteMeshType=SpriteMeshType.FullRect;t.SetTextureSettings(s);
    }
    [MenuItem("Tools/CharacterForge/Build layered rigs")]
    public static void BuildAll()
    {
        const string root="Assets/CharacterForge/Characters";if(!Directory.Exists(root))return;
        foreach(var file in Directory.GetFiles(root,"rig.json",SearchOption.AllDirectories)){
            try{Build(file.Replace('\\','/'));}catch(Exception e){Debug.LogError("CharacterForge rig: "+file+"\n"+e);}
        }
        AssetDatabase.SaveAssets();
    }
    private static void Build(string file)
    {
        var r=JsonUtility.FromJson<Rig>(File.ReadAllText(file));
        if(r==null||r.schemaVersion!=1||r.layers==null||r.bounds==null||r.bounds.Length!=4)throw new InvalidDataException("Invalid rig manifest");
        var folder=Path.GetDirectoryName(file).Replace('\\','/');var output=AssetDatabase.GenerateUniqueAssetPath(folder+"/GeneratedRig");
        AssetDatabase.CreateFolder(folder,Path.GetFileName(output));
        var go=new GameObject(r.name+" - "+r.direction);var bones=new Transform[10];var pivots=new Vector2[10];
        float w=r.bounds[2]-r.bounds[0],h=r.bounds[3]-r.bounds[1],ppu=Mathf.Clamp(r.pixelsPerUnit,8,1024);
        float[] xs={.5f,.5f,.28f,.17f,.72f,.83f,.38f,.38f,.62f,.62f};
        float[] ys={.19f,.51f,.24f,.365f,.24f,.365f,.51f,.755f,.51f,.755f};
        for(int i=0;i<10;i++){pivots[i]=new Vector2(r.bounds[0]+w*xs[i],r.bounds[1]+h*ys[i]);bones[i]=new GameObject(Names[i]).transform;}
        foreach(var l in r.layers){if(l.bone<0||l.bone>=10||l.pivot==null||l.pivot.Length!=2)throw new InvalidDataException("Invalid bone");pivots[l.bone]=new Vector2(l.pivot[0],l.pivot[1]);}
        try{
            for(int i=0;i<10;i++){
                bones[i].SetParent(Parents[i]<0?go.transform:bones[Parents[i]],false);
                Vector2 origin=Parents[i]<0?new Vector2(r.bounds[0]+w*.5f,r.bounds[3]):pivots[Parents[i]];
                bones[i].localPosition=new Vector3((pivots[i].x-origin.x)/ppu,(origin.y-pivots[i].y)/ppu,0);
            }
            foreach(var l in r.layers){
                var path=folder+"/"+l.path;AssetDatabase.ImportAsset(path,ImportAssetOptions.ForceUpdate);var sprite=AssetDatabase.LoadAssetAtPath<Sprite>(path);
                if(sprite==null)throw new InvalidDataException("Missing sprite: "+path);
                var visual=new GameObject("Art");visual.transform.SetParent(bones[l.bone],false);
                visual.transform.localPosition=new Vector3(((l.rect[0]+l.rect[2])*.5f-pivots[l.bone].x)/ppu,(pivots[l.bone].y-(l.rect[1]+l.rect[3])*.5f)/ppu,0);
                var sr=visual.AddComponent<SpriteRenderer>();sr.sprite=sprite;sr.sortingOrder=l.bone==0?9:l.bone==1?8:l.bone>=6?l.bone-6:l.bone+2;
            }
            var controller=AnimatorController.CreateAnimatorControllerAtPath(output+"/Character.controller");
            var machine=controller.layers[0].stateMachine;var states=new AnimatorState[4];string[] clips={"idle","walk","jump","cast"};
            for(int clip=0;clip<4;clip++){
                var animation=new AnimationClip{name=clips[clip],frameRate=16};
                for(int bone=0;bone<10;bone++){
                    var keys=new Keyframe[17];
                    for(int f=0;f<=16;f++){
                        float t=f/16f,s=Mathf.Sin(t*Mathf.PI*2),angle=0;
                        if(clip==1){float amplitude=r.direction=="side"?24:3;if(bone==6||bone==8)angle=(bone==6?1:-1)*amplitude*s;if(bone==7||bone==9)angle=Mathf.Max(0,(bone==7?-1:1)*s)*amplitude;if(bone>=2&&bone<=5)angle=(bone<=3?-1:1)*s*8;}
                        if(clip==3&&bone>=2&&bone<=5)angle=(bone<=3?1:-1)*Mathf.Sin(t*Mathf.PI)*12;
                        keys[f]=new Keyframe(t,angle);
                    }
                    var path=AnimationUtility.CalculateTransformPath(bones[bone],go.transform);
                    AnimationUtility.SetEditorCurve(animation,EditorCurveBinding.FloatCurve(path,typeof(Transform),"localEulerAnglesRaw.z"),new AnimationCurve(keys));
                }
                if(clip==2){var rest=bones[1].localPosition.y;var keys=new Keyframe[17];for(int f=0;f<=16;f++){float t=f/16f;keys[f]=new Keyframe(t,rest+Mathf.Sin(t*Mathf.PI)*h/ppu*.1f);}AnimationUtility.SetEditorCurve(animation,EditorCurveBinding.FloatCurve("body",typeof(Transform),"m_LocalPosition.y"),new AnimationCurve(keys));}
                var cs=AnimationUtility.GetAnimationClipSettings(animation);cs.loopTime=clip<2;AnimationUtility.SetAnimationClipSettings(animation,cs);
                AssetDatabase.CreateAsset(animation,output+"/"+clips[clip]+".anim");states[clip]=machine.AddState(clips[clip]);states[clip].motion=animation;
            }
            machine.defaultState=states[0];controller.AddParameter("Speed",AnimatorControllerParameterType.Float);
            var walk=states[0].AddTransition(states[1]);walk.hasExitTime=false;walk.duration=0;walk.AddCondition(AnimatorConditionMode.Greater,.1f,"Speed");
            var idle=states[1].AddTransition(states[0]);idle.hasExitTime=false;idle.duration=0;idle.AddCondition(AnimatorConditionMode.Less,.1f,"Speed");
            for(int i=2;i<4;i++){string trigger=i==2?"Jump":"Cast";controller.AddParameter(trigger,AnimatorControllerParameterType.Trigger);var enter=machine.AddAnyStateTransition(states[i]);enter.canTransitionToSelf=false;enter.hasExitTime=false;enter.duration=0;enter.AddCondition(AnimatorConditionMode.If,0,trigger);var exit=states[i].AddTransition(states[0]);exit.hasExitTime=true;exit.exitTime=1;exit.duration=0;}
            go.AddComponent<Animator>().runtimeAnimatorController=controller;EditorUtility.SetDirty(controller);
            PrefabUtility.SaveAsPrefabAsset(go,output+"/Layered.prefab");Debug.Log("CharacterForge: created "+output+"/Layered.prefab. Art/identity review required.");
        }finally{UnityEngine.Object.DestroyImmediate(go);}
    }
    [MenuItem("Tools/CharacterForge/Validate layered rigs")]
    public static void ValidateAll()
    {
        int checkedCount=0,failures=0;
        foreach(var guid in AssetDatabase.FindAssets("t:Prefab",new[]{"Assets/CharacterForge/Characters"})){
            var path=AssetDatabase.GUIDToAssetPath(guid);if(!path.Contains("/GeneratedRig")||!path.EndsWith("/Layered.prefab",StringComparison.Ordinal))continue;
            checkedCount++;var go=AssetDatabase.LoadAssetAtPath<GameObject>(path);var animator=go.GetComponent<Animator>();
            bool valid=animator!=null&&animator.runtimeAnimatorController!=null&&animator.runtimeAnimatorController.animationClips.Length==4;
            valid=valid&&go.GetComponentsInChildren<SpriteRenderer>(true).All(s=>s.sprite!=null);
            valid=valid&&go.GetComponentsInChildren<SpriteRenderer>(true).Length>0;
            if(!valid){failures++;Debug.LogError("CharacterForge validation failed: "+path);}
        }
        if(checkedCount==0)Debug.LogWarning("CharacterForge: no built layered prefabs found. Build layered rigs first.");
        else Debug.Log("CharacterForge structural validation: "+checkedCount+" prefabs, "+failures+" failures. This does not validate art quality, contacts or identity.");
    }
}
