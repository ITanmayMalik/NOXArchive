/** Normalizes accents and case for deterministic keyboard search. @param {string} value Search text. @returns {string} Comparable text. */
function normalize(value){return String(value||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();}

/** Scores consecutive matches and word starts above sparse subsequences. @param {string} value Candidate label. @param {string} query User query. @returns {number} Match score or -1. */
export function fuzzyScore(value,query){
  const text=normalize(value),needle=normalize(query).trim();if(!needle)return 0;
  const exact=text.indexOf(needle);if(exact>=0)return 1000-exact-0.1*(text.length-needle.length);
  let position=0,last=-2,score=0;
  for(const character of needle){if(character===" ")continue;const index=text.indexOf(character,position);if(index<0)return -1;score+=index===last+1?12:2;if(index===0||/[\s/._-]/.test(text[index-1]))score+=8;score-=Math.min(10,index-position);last=index;position=index+1;}
  return score;
}

/** Ranks search results stably without mutating source objects. @param {Array<object>} entries Titles and labels. @param {string} query Search phrase. @returns {Array<object>} Ranked matches. */
export function rankCommands(entries,query){return entries.map((entry,index)=>({entry,index,score:fuzzyScore(`${entry.title} ${entry.label || ""}`,query)})).filter(item=>item.score>=0).sort((a,b)=>b.score-a.score||a.index-b.index).map(item=>item.entry);}
