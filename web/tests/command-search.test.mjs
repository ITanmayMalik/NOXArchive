import test from "node:test";
import assert from "node:assert/strict";
import {fuzzyScore,rankCommands} from "../dist/features/command-search.js";
test("command search matches sparse initials, accents and issue keys",()=>{assert(fuzzyScore("Website launch","wsl")>=0);assert(fuzzyScore("Zoë release","zoe")>=0);assert(fuzzyScore("BLT-104 · Done","bt104")>=0);assert.equal(fuzzyScore("Website launch","xyz"),-1);});
test("exact phrases outrank sparse matches and stable ordering breaks ties",()=>{const entries=[{title:"White space layout"},{title:"Website launch"},{title:"Website launch"}];assert.deepEqual(rankCommands(entries,"website"),entries.slice(1));assert.equal(rankCommands(entries,"wsl").length,3);assert.deepEqual(entries[0],{title:"White space layout"});});
