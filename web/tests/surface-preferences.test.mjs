import test from "node:test";
import assert from "node:assert/strict";
import {surfaceMaterial} from "../dist/features/surface-preferences.js";

test("appearance accepts only supported material values",()=>{
  assert.equal(surfaceMaterial({material:"solid"}),"solid");assert.equal(surfaceMaterial({material:"glass"}),"glass");for(const value of [null,undefined,{},"solid",{material:"<style>"},{material:true}])assert.equal(surfaceMaterial(value),"glass");
});
