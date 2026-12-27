// Intentionally outside hooks. Never interpret prompt text, stdin or an
// environment-provided executable as a human decision.
import child from 'node:child_process';

export function approvalText(active,id,p){
  const scope=p.scope==='shared'?'All chats and workers on this profile':'Only this thread';
  const lines=['Fuel Guard '+active.version+' / '+active.id,scope,'Requesting thread '+id,
    'Today '+p.day+' / '+p.timeZone+' / '+p.used+' points used of '+p.limit];
  if(p.action==='reconcile'){
    lines.push('Reset gap. Observed usage may be incomplete.',
      'Accept weekly '+p.remaining+'% with reset '+new Date(p.reset*1000).toISOString()+'?',
      'Verify your independent ledger. Set total used to '+p.total+' points.',
      'Remaining for requesting thread: '+p.left+' points. Other grants still apply.');
  }else if(p.action==='waive'||p.action==='withdraw'){
    const local=new Intl.DateTimeFormat('en-GB',{timeZone:p.timeZone,dateStyle:'full',timeStyle:'long'});
    lines.push(p.action==='waive'?'Suspend daily pacing until':'Withdraw waiver ending',
      local.format(new Date(p.until)),p.until,'Usage and quota alerts continue.');
  }else if(p.action==='limit'){
    lines.push('Persistent daily limit for this profile',
      p.before.dailyLimit+' -> '+(p.after.dailyLimit??'OFF'));
  }else{
    lines.push(p.action==='revoke'?'Revoke temporary grant':'Grant '+p.after.grant+' daily points total',
      'Through the end of this local day only.',
      'Effective total for this thread '+p.after.limit+', weekly floor '+p.after.floor+'%.');
  }
  return [...lines,'Approve this change?'].join('\n');
}

export function askDesktop(message){
  const opts={encoding:'utf8',timeout:65000,windowsHide:true,stdio:['ignore','pipe','pipe'],maxBuffer:4096};
  let result;
  if(process.platform==='win32'){
    // Fixed system location. No PATH, profiles, custom modules or input interpolation.
    const root='C:\\Windows';
    const code='try { $null=[Reflection.Assembly]::LoadWithPartialName("PresentationFramework"); '+
      '$choice=[System.Windows.MessageBox]::Show($env:FG_MESSAGE,"Fuel Guard","YesNo","Warning","No"); '+
      'if ($choice -eq "Yes") { [Console]::Write("Approved"); exit 0 } } catch {}; exit 1';
    result=child.spawnSync(root+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      ['-NoProfile','-NonInteractive','-Command',code],{...opts,cwd:root+'\\System32',
        env:{SystemRoot:root,windir:root,PATH:root+'\\System32',FG_MESSAGE:message,
          PSModulePath:root+'\\System32\\WindowsPowerShell\\v1.0\\Modules'}});
  }else if(process.platform==='darwin'){
    const script='on run argv\nset answer to display dialog (item 1 of argv) buttons {"Cancel","Approve"} default button "Cancel" cancel button "Cancel" with title "Fuel Guard" giving up after 60\nif not (gave up of answer) and (button returned of answer is "Approve") then return "Approved"\nend run';
    result=child.spawnSync('/usr/bin/osascript',['-e',script,message],{...opts,cwd:'/',env:{PATH:'/usr/bin:/bin'}});
  }else if(process.platform==='linux'){
    const env={PATH:'/usr/bin:/bin'};
    for(const k of ['DISPLAY','WAYLAND_DISPLAY','XDG_RUNTIME_DIR','XAUTHORITY'])
      if(process.env[k])env[k]=process.env[k];
    if(!env.DISPLAY&&!env.WAYLAND_DISPLAY)return false;
    result=child.spawnSync('/usr/bin/zenity',['--question','--default-cancel','--no-markup','--timeout=60',
      '--title=Fuel Guard','--ok-label=Approve','--cancel-label=Cancel','--text='+message],{...opts,cwd:'/',env});
  }else return false;
  return !result.error&&!result.signal&&result.status===0&&
    (process.platform==='linux'||result.stdout?.trim()==='Approved');
}
