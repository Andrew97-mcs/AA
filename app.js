import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const $=s=>document.querySelector(s);
const config=window.TEAM_POINTS_SUPABASE;
const db=createClient(config.url,config.anonKey);
const rules=[{points:1,text:"Complete task on time"},{points:2,text:"Complete on time with no mistake"},{points:1,text:"Ask for task when no task on hand"},{points:1,text:"Give suggestion to solve a problem"},{points:3,text:"Solve a problem independently"}];
const monthStart=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-01"};
const monthName=new Intl.DateTimeFormat("en",{month:"long",year:"numeric"}).format(new Date());
let selectedRule=0,user=null,profile=null,members=[],entries=[];
function toast(text){const el=$("#toast");el.textContent=text;el.classList.add("visible");clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>el.classList.remove("visible"),2500)}
function esc(s){const p=document.createElement("span");p.textContent=s||"";return p.innerHTML}
function points(id){return entries.filter(x=>x.member_id===id&&!x.undone_at).reduce((sum,x)=>sum+x.points,0)}
function render(){
 $("#month-label").textContent=monthName+" competition";
 $("#signed-in-as").textContent=user?(profile?profile.display_name:user.email):"Sign in to score";
 $("#login-button").textContent=user?"Sign out":"Sign in";
 $("#criteria-picker").innerHTML=rules.map((r,i)=>'<button class="criterion '+(i===selectedRule?"active":"")+'" data-rule="'+i+'"><span class="criterion-points">+'+r.points+'</span><span class="criterion-copy">'+r.text+"</span></button>").join("");
 const rule=rules[selectedRule];$("#selected-points").textContent="+"+rule.points+": "+rule.text;
 $("#member-count").textContent=members.length+" members";
 $("#member-list").innerHTML=members.map(m=>'<button class="member-card" data-member="'+m.id+'" aria-label="Award '+rule.points+" points to "+esc(m.name)+'"><span class="avatar">'+esc(m.name.slice(0,2).toUpperCase())+'</span><span class="member-name">'+esc(m.name)+'</span><span class="member-meta">Tap to award</span><span class="member-points">'+points(m.id)+" pts this month</span></button>").join("");
 const ranked=[...members].sort((a,b)=>points(b.id)-points(a.id)||a.name.localeCompare(b.name));
 $("#leaderboard-list").innerHTML=ranked.map((m,i)=>'<li class="leader-row"><span class="rank">'+(i+1)+'</span><span><span class="leader-name">'+esc(m.name)+'</span><span class="leader-team">'+(points(m.id)?"Active this month":"No points yet")+'</span></span><span class="leader-score">'+points(m.id)+" pts</span></li>").join("");
 $("#history-list").innerHTML=entries.length?entries.map(e=>'<div class="history-row"><span><strong>'+esc(e.members?.name)+" <span class=\"history-points\">+"+e.points+'</span></strong><span class="history-detail">'+esc(e.reason)+" · awarded by "+esc(e.profiles?.display_name)+" · "+new Date(e.awarded_at).toLocaleString()+'</span>'+(e.undone_at?'<span class="history-detail">Corrected / undone</span>':"")+'</span><span class="history-action">'+(!e.undone_at&&user?'<button class="undo-button" data-undo="'+e.id+'">Undo</button>':"")+"</span></div>").join(""):'<p class="history-detail">No points have been awarded yet.</p>';
}
async function load(){
 const m=await db.from("members").select("*").eq("active",true).order("name");if(m.error){toast("Database setup is still needed.");return}members=m.data||[];
 const p=await db.from("point_entries").select("*,members(name),profiles(display_name,role)").eq("competition_month",monthStart()).order("awarded_at",{ascending:false});entries=p.data||[];
 if(user){const q=await db.from("profiles").select("*").eq("id",user.id).single();profile=q.data||null}
 render();
}
async function award(id){
 if(!user){$("#login-dialog").showModal();return}
 const rule=rules[selectedRule],result=await db.from("point_entries").insert({member_id:id,leader_id:user.id,points:rule.points,reason:rule.text,competition_month:monthStart()});
 if(result.error){toast(result.error.message);return}toast("Points awarded");await load();
}
async function undo(id){
 if(!user)return;
 const result=await db.from("point_entries").update({undone_at:new Date().toISOString(),undone_by:user.id}).eq("id",id);
 if(result.error){toast("Only the awarding leader or admin can undo this.");return}toast("Entry undone");await load();
}
document.addEventListener("click",async e=>{
 const r=e.target.closest("[data-rule]");if(r){selectedRule=+r.dataset.rule;render()}
 const m=e.target.closest("[data-member]");if(m)await award(m.dataset.member);
 const u=e.target.closest("[data-undo]");if(u)await undo(u.dataset.undo);
});
$("#login-button").onclick=async()=>{if(user){await db.auth.signOut();user=null;profile=null;render()}else $("#login-dialog").showModal()};
$("#login-form").onsubmit=async e=>{e.preventDefault();const email=$("#login-email").value.trim();const result=await db.auth.signInWithOtp({email,options:{emailRedirectTo:window.location.origin+"/"}});if(result.error){toast(result.error.message);return}$("#login-dialog").close();toast("Check your email for the sign-in link.")};
$("#manage-button").onclick=()=>$("#manage-dialog").showModal();$("#history-button").onclick=()=>$("#history-dialog").showModal();document.querySelectorAll(".close-dialog").forEach(b=>b.onclick=()=>b.closest("dialog").close());
$("#member-form").onsubmit=async e=>{e.preventDefault();if(!user){toast("Sign in as an admin first.");return}const name=$("#member-name").value.trim(),r=await db.from("members").insert({name});if(r.error){toast(r.error.message);return}$("#member-name").value="";await load()};
$("#leader-form").onsubmit=e=>{e.preventDefault();toast("Leaders sign in with their own email link.")};
$("#reset-button").onclick=()=>toast("Shared records cannot be reset from the app.");$("#export-button").onclick=()=>toast("Export will be added in the admin release.");
const auth=await db.auth.getUser();user=auth.data.user;await load();
db.channel("team-points-live").on("postgres_changes",{event:"*",schema:"public",table:"point_entries"},load).on("postgres_changes",{event:"*",schema:"public",table:"members"},load).subscribe();
db.auth.onAuthStateChange(async(_event,session)=>{user=session?.user||null;profile=null;await load()});
