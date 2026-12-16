using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEditor.Build.Reporting;
using UnityEngine;
public static class WebBuild {
 public static void Run() {
  var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
  new GameObject("RabbitRun").AddComponent<MonsterRun.RunnerView>();
  EditorSceneManager.SaveScene(scene,"Assets/Meadow.unity");
  PlayerSettings.companyName="HSVAI"; PlayerSettings.productName="Monster User - Rabbit Run";
  PlayerSettings.defaultWebScreenWidth=1280; PlayerSettings.defaultWebScreenHeight=720;
  PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
  PlayerSettings.WebGL.dataCaching=true; PlayerSettings.WebGL.memorySize=128;
  PlayerSettings.WebGL.exceptionSupport=WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
  PlayerSettings.colorSpace=ColorSpace.Gamma;
  PlayerSettings.SetScriptingBackend(BuildTargetGroup.WebGL,ScriptingImplementation.IL2CPP);
  var shaders=new[]{Shader.Find("Standard"),Shader.Find("Unlit/Color")};
  var g=new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/GraphicsSettings.asset")[0]);
  var p=g.FindProperty("m_AlwaysIncludedShaders"); int n=p.arraySize;
  foreach(var s in shaders){p.InsertArrayElementAtIndex(n); p.GetArrayElementAtIndex(n++).objectReferenceValue=s;} g.ApplyModifiedProperties();
  var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{"Assets/Meadow.unity"},locationPathName="site/play",target=BuildTarget.WebGL,options=BuildOptions.None});
  Debug.Log("MONSTER_BUILD_RESULT "+report.summary.result+" "+report.summary.totalSize);
  if(report.summary.result!=BuildResult.Succeeded) EditorApplication.Exit(1);
 }
}
