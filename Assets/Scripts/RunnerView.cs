using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
namespace MonsterRun {
public class RunnerView : MonoBehaviour {
 [DllImport("__Internal")] static extern void MonsterEvent(string json);
 public RunnerModel Model=new RunnerModel();
 Transform rabbit,body,earL,earR; Transform[] feet=new Transform[4];
 readonly Dictionary<int,Transform> enemies=new Dictionary<int,Transform>();
 readonly List<Transform> scenery=new List<Transform>(); readonly List<Transform> clouds=new List<Transform>();
 readonly List<Transform> grass=new List<Transform>();
 Material cream,pink,black,brown,fox,gray,green,darkGreen,stone,gold,blue,red,white;
 Transform[] warning=new Transform[3]; AudioSource audioSource; Dictionary<string,AudioClip> clips=new Dictionary<string,AudioClip>();
 bool muted=false; float tick,sendAt,flash; int sentEnd; Camera cam;
 [Serializable] class State { public string type="state"; public int lane,hp,charge,mice,wolves; public float distance,jump,slide; public bool running,gameOver; public string message; }
 void Send(string json) {
 #if UNITY_WEBGL && !UNITY_EDITOR
 MonsterEvent(json);
 #endif
 }
 Material Mat(string hex){Color c; ColorUtility.TryParseHtmlString(hex,out c); var m=new Material(Shader.Find("Standard"));m.color=c;m.SetFloat("_Glossiness",.05f);return m;}
 Transform Shape(Transform p,string name,PrimitiveType type,Vector3 pos,Vector3 scale,Material m){var g=GameObject.CreatePrimitive(type);g.name=name;g.transform.SetParent(p,false);g.transform.localPosition=pos;g.transform.localScale=scale;g.GetComponent<Renderer>().sharedMaterial=m;var collider=g.GetComponent<Collider>();if(collider)Destroy(collider);return g.transform;}
 Transform Ball(Transform p,string n,Vector3 pos,Vector3 scale,Material m){return Shape(p,n,PrimitiveType.Sphere,pos,scale,m);}
 Transform Box(Transform p,string n,Vector3 pos,Vector3 scale,Material m){return Shape(p,n,PrimitiveType.Cube,pos,scale,m);}
 Transform Root(string n,Transform parent=null){var g=new GameObject(n).transform;g.SetParent(parent,false);return g;}
 void Awake(){
  Application.targetFrameRate=60; QualitySettings.shadows=ShadowQuality.All;QualitySettings.shadowDistance=55;QualitySettings.antiAliasing=2;
  cream=Mat("#FFF3D9");pink=Mat("#EDABAA");black=Mat("#293F3B");brown=Mat("#947053");fox=Mat("#D77B3D");gray=Mat("#71818B");green=Mat("#95B879");darkGreen=Mat("#507C5B");stone=Mat("#A8B6A2");gold=Mat("#F8CD70");blue=Mat("#7FBFC1");red=Mat("#D96F54");white=Mat("#FFFCED");
  RenderSettings.fog=true;RenderSettings.fogColor=new Color(.76f,.85f,.76f);RenderSettings.fogMode=FogMode.Linear;RenderSettings.fogStartDistance=55;RenderSettings.fogEndDistance=125;
  RenderSettings.ambientLight=new Color(.72f,.78f,.67f);
  cam=new GameObject("Meadow Camera").AddComponent<Camera>();cam.transform.position=new Vector3(0,7.2f,-11);cam.transform.LookAt(new Vector3(0,.9f,16));cam.fieldOfView=54;cam.backgroundColor=new Color(.69f,.83f,.83f);cam.farClipPlane=180;
  var sun=new GameObject("Afternoon Sun").AddComponent<Light>();sun.type=LightType.Directional;sun.intensity=1.15f;sun.color=new Color(1,.91f,.72f);sun.transform.rotation=Quaternion.Euler(42,-32,0);sun.shadows=LightShadows.Soft;sun.shadowStrength=.35f;
  Box(null,"Meadow",new Vector3(0,-.3f,50),new Vector3(220,.5f,220),green);
  var path=Mat("#C8CE98");Box(null,"Soft trail",new Vector3(0,-.035f,48),new Vector3(8.6f,.06f,120),path);
  for(int i=0;i<2;i++)Box(null,"Lane seam",new Vector3((i==0?-1:1)*1.4f,.005f,48),new Vector3(.055f,.02f,120),green);
  UnityEngine.Random.InitState(313);
  for(int i=0;i<65;i++){
   float side=i%2==0?-1:1; float x=side*UnityEngine.Random.Range(6,42);float z=UnityEngine.Random.Range(-12,115);var t=Root("Meadow decoration");t.position=new Vector3(x,0,z);scenery.Add(t);
   if(i%5==0){Ball(t,"Hill",new Vector3(0,-1,0),new Vector3(15,8,15),darkGreen);}
   else if(i%3==0){Box(t,"Tree trunk",new Vector3(0,1.5f,0),new Vector3(.55f,3,.6f),brown);Ball(t,"Crown",new Vector3(0,4,0),new Vector3(3.8f,4,3.2f),darkGreen);Ball(t,"Crown light",new Vector3(.8f,4.8f,-.3f),new Vector3(2.5f,2.8f,2.5f),green);}
   else if(i%3==1){Ball(t,"Rock",new Vector3(0,.25f,0),new Vector3(1.6f,.9f,1.2f),stone);}
   else {for(int j=0;j<4;j++){var blade=Box(t,"Grass",new Vector3(j*.18f,.3f,0),new Vector3(.08f,.6f,.08f),darkGreen);grass.Add(blade);}Ball(t,"Flower",new Vector3(.2f,.75f,0),Vector3.one*.22f,i%2==0?gold:pink);}
  }
  for(int i=0;i<12;i++){var c=Root("Drifting cloud");c.position=new Vector3(UnityEngine.Random.Range(-65,65),UnityEngine.Random.Range(17,26),UnityEngine.Random.Range(35,110));for(int j=0;j<3;j++)Ball(c,"Cloud",new Vector3(j*3,0,0),new Vector3(7,2.2f+j*.4f,4),white);clouds.Add(c);}
  for(int i=0;i<3;i++){warning[i]=Box(null,"Threat lane",new Vector3((i-1)*2.8f,.025f,9),new Vector3(2.55f,.03f,18),red);warning[i].gameObject.SetActive(false);}
  rabbit=MakeRabbit();audioSource=gameObject.AddComponent<AudioSource>();audioSource.volume=.18f;
  foreach(var name in new[]{"jump","slide","stomp","hit","wolf","move"}){int len=name=="wolf"?10000:4200;float[] a=new float[len];float freq=name=="stomp"?700:name=="hit"?100:name=="wolf"?350:440;for(int i=0;i<len;i++){float t=(float)i/22050;a[i]=Mathf.Sin(t*freq*(1+t*2)*Mathf.PI*2)*(1-(float)i/len)*.5f;}var clip=AudioClip.Create(name,len,1,22050,false);clip.SetData(a,0);clips[name]=clip;}
  Model.Feedback+=Feedback;Model.Reset(313);Send("{\"type\":\"ready\"}");
 }
 Transform MakeRabbit(){var r=Root("Luke the rabbit");body=Ball(r,"Body",new Vector3(0,.67f,0),new Vector3(.95f,1.05f,1.35f),cream);var head=Ball(r,"Head",new Vector3(0,1.13f,.58f),new Vector3(.85f,.83f,.8f),cream);
  earL=Ball(r,"Left ear",new Vector3(-.23f,1.95f,.65f),new Vector3(.23f,1.1f,.26f),cream);earR=Ball(r,"Right ear",new Vector3(.23f,1.95f,.65f),new Vector3(.23f,1.1f,.26f),cream);
  Ball(earL,"Pink",new Vector3(0,.02f,-.22f),new Vector3(.5f,.72f,.2f),pink);Ball(earR,"Pink",new Vector3(0,.02f,-.22f),new Vector3(.5f,.72f,.2f),pink);
  Ball(r,"Tail",new Vector3(0,.75f,-.75f),Vector3.one*.49f,white);
  for(int i=0;i<4;i++)feet[i]=Ball(r,"Foot",new Vector3(i%2==0?-.37f:.37f,.21f,i<2?-.38f:.45f),new Vector3(.36f,.32f,.58f),cream);
  Ball(r,"Eye",new Vector3(-.37f,1.25f,.7f),Vector3.one*.12f,black);Ball(r,"Eye",new Vector3(.37f,1.25f,.7f),Vector3.one*.12f,black);Ball(r,"Nose",new Vector3(0,1.05f,1),Vector3.one*.13f,pink);return r;}
 Transform MakeEnemy(Encounter e){var r=Root(e.Kind.ToString());
  if(e.Kind==EnemyKind.Mouse){Ball(r,"Body",new Vector3(0,.27f,0),new Vector3(.65f,.48f,.9f),brown);Ball(r,"Head",new Vector3(0,.38f,-.35f),new Vector3(.5f,.46f,.5f),brown);for(int s=-1;s<=1;s+=2){Ball(r,"Ear",new Vector3(s*.22f,.65f,-.3f),new Vector3(.23f,.27f,.1f),pink);Ball(r,"Eye",new Vector3(s*.19f,.44f,-.57f),Vector3.one*.08f,black);}Box(r,"Tail",new Vector3(0,.13f,.65f),new Vector3(.07f,.07f,.7f),pink);}
  else if(e.Kind==EnemyKind.Hawk){Ball(r,"Bird",new Vector3(0,1,0),new Vector3(.5f,.6f,1),brown);for(int s=-1;s<=1;s+=2)Box(r,"Wing",new Vector3(s*.75f,1.05f,0),new Vector3(1.2f,.1f,.65f),brown);Box(r,"Beak",new Vector3(0,1,-.6f),new Vector3(.2f,.16f,.3f),gold);}
  else if(e.Kind==EnemyKind.Arrow){Box(r,"Arrow",new Vector3(0,1,0),new Vector3(.08f,.08f,2.5f),brown);Box(r,"Arrowhead",new Vector3(0,1,-1.3f),new Vector3(.25f,.2f,.4f),stone);}
  else if(e.Kind==EnemyKind.Human){Ball(r,"Head",new Vector3(0,2,0),Vector3.one*.6f,cream);Box(r,"Tunic",new Vector3(0,1.25f,0),new Vector3(.8f,1,.5f),darkGreen);for(int s=-1;s<=1;s+=2)Box(r,"Leg",new Vector3(s*.23f,.42f,0),new Vector3(.28f,.85f,.3f),brown);var bow=Shape(r,"Bow",PrimitiveType.Cylinder,new Vector3(.72f,1.4f,-.3f),new Vector3(.08f,.6f,.08f),gold);bow.localRotation=Quaternion.Euler(20,0,20);Box(r,"Arm",new Vector3(.38f,1.35f,-.3f),new Vector3(.7f,.2f,.2f),cream);}
  else{bool f=e.Kind==EnemyKind.Fox;var fur=f?fox:gray;float size=f?1:1.4f;var animal=Root("Animal",r);animal.localScale=Vector3.one*size;Ball(animal,"Body",new Vector3(0,.85f,0),new Vector3(1,1.1f,1.9f),fur);Ball(animal,"Head",new Vector3(0,1.3f,-.8f),new Vector3(.9f,.85f,.95f),fur);Ball(animal,"Muzzle",new Vector3(0,1.05f,-1.3f),new Vector3(.58f,.4f,.65f),cream);Ball(animal,"Nose",new Vector3(0,1.1f,-1.64f),Vector3.one*.17f,black);
   for(int s=-1;s<=1;s+=2){var ear=Box(animal,"Pointed ear",new Vector3(s*.32f,1.85f,-.7f),new Vector3(.25f,.6f,.3f),fur);ear.localRotation=Quaternion.Euler(0,0,s*-18);Ball(animal,"Eye",new Vector3(s*.34f,1.4f,-1.18f),Vector3.one*.12f,black);for(int z=-1;z<=1;z+=2)Box(animal,"Leg",new Vector3(s*.38f,.35f,z*.6f),new Vector3(.27f,.7f,.3f),fur);}
   var tail=Ball(animal,"Tail",new Vector3(.2f,1,1.15f),new Vector3(.5f,.5f,1.3f),fur);tail.localRotation=Quaternion.Euler(0,-25,0);
   if(f){Box(animal,"Raised paw",new Vector3(e.Side*.85f,1.55f,-.7f),new Vector3(.65f,.32f,.4f),cream);}else if(e.Kind==EnemyKind.WolfWeak){Shape(r,"Weak point",PrimitiveType.Cylinder,new Vector3(0,.06f,0),new Vector3(2.4f,.03f,2.4f),gold);Ball(r,"Weak glow",new Vector3(0,2.9f,0),Vector3.one*.45f,gold);}
  }return r;}
 void Feedback(string action){if(!muted&&clips.ContainsKey(action))audioSource.PlayOneShot(clips[action]);if(action=="hit")flash=.4f;Send("{\"type\":\"feedback\",\"action\":\""+action+"\"}");}
 public void StartGame(string seed){int s; if(!int.TryParse(seed,out s))s=Environment.TickCount;Model.Reset(s);sentEnd=0;foreach(var t in enemies.Values)Destroy(t.gameObject);enemies.Clear();Model.Start();}
 public void Action(string action){if(action=="left")Model.Move(-1);if(action=="right")Model.Move(1);if(action=="jump")Model.Jump();if(action=="slide")Model.Slide();}
 public void PauseGame(string unused){Model.Running=false;}
 public void ResumeGame(string unused){if(!Model.GameOver&&sentEnd==0)Model.Running=true;}
 public void SetMuted(string value){muted=value=="true";}
 void OnApplicationFocus(bool focus){if(!focus&&Model.Running){Model.Running=false;Send("{\"type\":\"paused\"}");}}
 void Update(){float dt=Mathf.Min(Time.deltaTime,.05f);tick+=dt;
  if(Model.Running){if(Input.GetKeyDown(KeyCode.LeftArrow))Action("left");if(Input.GetKeyDown(KeyCode.RightArrow))Action("right");if(Input.GetKeyDown(KeyCode.UpArrow))Action("jump");if(Input.GetKeyDown(KeyCode.DownArrow))Action("slide");Model.Tick(dt);}
  float speed=Model.Running?Model.Speed:0;
  rabbit.position=new Vector3(Mathf.Lerp(rabbit.position.x,(Model.Lane-1)*2.8f,dt*18),Model.JumpHeight+(Model.Running&&!Model.IsSliding?Mathf.Abs(Mathf.Sin(tick*13))*.07f:0),0);
  rabbit.localScale=new Vector3(1,Model.IsSliding?.35f:1,Model.IsSliding?1.3f:1);rabbit.localRotation=Quaternion.Euler(Model.JumpRemaining>0?-12:0,0,Mathf.Sin(tick*6)*(Model.Running?3:1));
  earL.localRotation=Quaternion.Euler(Mathf.Sin(tick*9)*8,0,-8);earR.localRotation=Quaternion.Euler(Mathf.Sin(tick*9+1)*8,0,8);
  for(int i=0;i<4;i++)feet[i].localRotation=Quaternion.Euler(Model.Running?Mathf.Sin(tick*16+i*Mathf.PI)*35:0,0,0);
  foreach(var t in scenery){t.position+=Vector3.back*speed*dt;if(t.position.z < -20)t.position+=Vector3.forward*135;}
  foreach(var t in grass)t.localRotation=Quaternion.Euler(0,0,Mathf.Sin(tick*2+t.position.z)*12);
  foreach(var c in clouds){c.position+=Vector3.right*dt*.5f;if(c.position.x>85)c.position+=Vector3.left*160;}
  foreach(var w in warning)w.gameObject.SetActive(false);
  var alive=new HashSet<int>();
  foreach(var e in Model.Enemies){if(e.Resolved)continue;alive.Add(e.Id);Transform t;if(!enemies.TryGetValue(e.Id,out t)){t=MakeEnemy(e);enemies[e.Id]=t;}t.position=new Vector3((e.Lane-1)*2.8f,0,e.Z);
   if(e.Kind==EnemyKind.Hawk){for(int j=0;j<t.childCount;j++){var part=t.GetChild(j);if(part.name=="Wing")part.localRotation=Quaternion.Euler(0,0,Mathf.Sin(tick*13)*18*Mathf.Sign(part.localPosition.x));}}
   if(e.Z<35&&e.Z>1){if(e.Kind==EnemyKind.Fox){warning[e.Lane].gameObject.SetActive(true);int a=e.Lane+e.Side;if(a>=0&&a<3)warning[a].gameObject.SetActive(true);}else if(e.Kind!=EnemyKind.Mouse&&e.Kind!=EnemyKind.WolfWeak){warning[e.Lane].gameObject.SetActive(true);}}
  }
  var remove=new List<int>();foreach(var pair in enemies)if(!alive.Contains(pair.Key)){Destroy(pair.Value.gameObject);remove.Add(pair.Key);}foreach(int id in remove)enemies.Remove(id);
  flash=Mathf.Max(0,flash-dt);cam.transform.position=new Vector3(flash>0?Mathf.Sin(tick*60)*flash*.18f:0,7.2f,-11);
  if(Time.unscaledTime>sendAt){sendAt=Time.unscaledTime+.12f;var state=new State{lane=Model.Lane,hp=Model.Health,charge=Model.Charge,mice=Model.Mice,wolves=Model.Wolves,distance=Model.Distance,jump=Model.JumpRemaining,slide=Model.SlideRemaining,running=Model.Running,gameOver=Model.GameOver,message=Model.Message};Send(JsonUtility.ToJson(state));}
  if(Model.GameOver&&sentEnd==0){sentEnd=1;Send("{\"type\":\"finish\",\"distance\":"+Mathf.FloorToInt(Model.Distance)+",\"mice\":"+Model.Mice+",\"wolves\":"+Model.Wolves+"}");}
 }
 void OnGUI(){float s=Screen.width/1280f;GUI.matrix=Matrix4x4.Scale(new Vector3(s,s,1));var style=new GUIStyle(GUI.skin.label){fontSize=20,fontStyle=FontStyle.Bold};style.normal.textColor=new Color(.15f,.25f,.21f);GUI.Label(new Rect(34,24,350,35),"MEADOW / RABBIT RUN",style);GUI.Label(new Rect(34,58,350,35),Mathf.FloorToInt(Model.Distance)+" m    "+new string('+',Mathf.Max(0,Model.Health))+"    "+Model.Charge+"%",style);
  if(Model.Message!=null)GUI.Label(new Rect(390,24,850,40),Model.Message,style);
  if(Model.Charge>=100){style.normal.textColor=new Color(.8f,.43f,.05f);GUI.Label(new Rect(34,94,1000,35),"POWER READY - JUMP AT THE WOLF'S GOLDEN OPENING",style);}
 }
}
}
