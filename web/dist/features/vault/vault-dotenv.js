const variable=/^[A-Za-z_][A-Za-z0-9_]*$/;

/** Decodes Android-compatible quoted dotenv escapes without evaluation or interpolation. @param {string} value Quoted content. @returns {string} Decoded content. */
function unescape(value){return value.replace(/\\([\s\S])/g,(_,character)=>({n:"\n",r:"\r",t:"\t","\\":"\\",'"':'"',"$":"$"}[character]??`\\${character}`));}

/** Parses an entire .env file atomically and rejects ambiguous or duplicate assignments. @param {string} document UTF-8 source. @param {string} environment Development or Production. @returns {Array<object>} Secret drafts. */
export function parseDotEnv(document,environment="Development"){
  if(new TextEncoder().encode(document).length>65_536)throw Error("Choose a .env file under 64 KiB.");
  const seen=new Set(),drafts=[];
  for(const [index,line]of document.replace(/^\uFEFF/,"").split(/\r?\n/).entries()){
    const assignment=line.trimStart().replace(/^export /,"");if(!assignment.trim()||assignment.startsWith("#"))continue;
    const separator=assignment.indexOf("="),name=assignment.slice(0,separator).trim();if(separator<0||!variable.test(name))throw Error(`Line ${index+1} needs a valid KEY=VALUE assignment.`);if(seen.has(name))throw Error(`Line ${index+1} repeats a key in this file.`);seen.add(name);
    const raw=assignment.slice(separator+1).trim();let value;
    if(raw.startsWith('"')||raw.startsWith("'")){
      const quote=raw[0];let end=1;for(;end<raw.length;end++){if(raw[end]===quote)break;if(quote==='"'&&raw[end]==="\\")end++;}
      if(end>=raw.length||!/^\s*(#.*)?$/.test(raw.slice(end+1)))throw Error(`Check the quotes on line ${index+1}.`);
      value=quote==='"'?unescape(raw.slice(1,end)):raw.slice(1,end);
    }else value=raw.startsWith("#")?"":raw.replace(/\s+#.*$/,"").trimEnd();
    drafts.push({name,value,environment:environment==="Production"?"Production":"Development"});
  }
  if(!drafts.length)throw Error("No keys were found in this .env file.");return drafts;
}

/** Exports one environment without variable interpolation or silent duplicate loss. @param {Array<object>} entries Secrets in the selected environment. @returns {string} Round-trippable dotenv text. */
export function formatDotEnv(entries){
  if(!entries.length)throw Error("There are no keys in this environment.");const names=new Set();
  return entries.map(entry=>{if(!variable.test(entry.name)||names.has(entry.name))throw Error("Rename invalid or duplicate keys before exporting .env.");names.add(entry.name);const value=/^[A-Za-z0-9._/:@%+,-]*$/.test(entry.value)?entry.value:`"${entry.value.replace(/\\/g,"\\\\").replace(/"/g,'\\"').replace(/\n/g,"\\n").replace(/\r/g,"\\r").replace(/\t/g,"\\t").replace(/\$/g,"\\$")}"`;return `${entry.name}=${value}`;}).join("\n")+"\n";
}
