import {readFile} from "node:fs/promises";

/** Supplies browser-public OAuth configuration only, never service-account credentials or tokens. @returns {Promise<object>} Public Google application identifiers. */
export async function publicDriveConfig() {
  let firebase={};try{firebase=JSON.parse(await readFile(new URL("../app/google-services.json",import.meta.url),"utf8"));}catch{}
  const clients=firebase.client || [],web=clients.flatMap(client=>client.oauth_client || []).find(client=>client.client_type===3);
  return {clientId:process.env.GOOGLE_DRIVE_CLIENT_ID || web?.client_id || "",apiKey:process.env.GOOGLE_DRIVE_API_KEY || clients[0]?.api_key?.[0]?.current_key || "",appId:process.env.GOOGLE_DRIVE_APP_ID || firebase.project_info?.project_number || ""};
}
