import fetch from "node-fetch";
import fs from "fs";

// Load env vars
const env = {};
fs.readFileSync(".env", "utf8").split("\n").forEach((line) => {
  const [key, val] = line.split("=");
  if (key && val) env[key] = val.trim();
});

const config = {
  baseUrl: env.CAMUNDA_BASE_URL,
  oauthUrl: env.CAMUNDA_OAUTH_URL,
  clientId: env.CAMUNDA_CLIENT_ID,
  clientSecret: env.CAMUNDA_CLIENT_SECRET,
};

console.log("📡 Testing process instance query...\n");

// Get token
const tokenRes = await fetch(config.oauthUrl, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: `client_id=${config.clientId}&client_secret=${config.clientSecret}&audience=zeebe.camunda.io&grant_type=client_credentials`,
});

if (!tokenRes.ok) {
  console.error("❌ OAuth failed");
  process.exit(1);
}

const { access_token } = await tokenRes.json();
console.log("✅ Token obtained\n");

// 1. Try simple query (no filter)
console.log("1️⃣  Testing: GET /process-instances (no filter)");
let res = await fetch(`${config.baseUrl}/process-instances`, {
  headers: { "Authorization": `Bearer ${access_token}` },
});
console.log(`Status: ${res.status}`);
const data = await res.json();
console.log(`Found ${data.items?.length || 0} instances`);
if (data.items?.length > 0) {
  console.log("First instance:", JSON.stringify(data.items[0], null, 2).substring(0, 300));
}

// 2. Try query with filter parameter
console.log("\n2️⃣  Testing: GET /process-instances?filter=...");
const filter = JSON.stringify({
  variables: [{ name: "applicationId", value: "TEST-123" }]
});
res = await fetch(`${config.baseUrl}/process-instances?filter=${encodeURIComponent(filter)}`, {
  headers: { "Authorization": `Bearer ${access_token}` },
});
console.log(`Status: ${res.status}`);
const body = await res.text();
console.log(`Response length: ${body.length}`);
if (res.ok) {
  try {
    const json = JSON.parse(body);
    console.log(`Found ${json.items?.length || 0} instances`);
  } catch (e) {
    console.log("Response:", body.substring(0, 200));
  }
} else {
  console.log("Error:", body.substring(0, 300));
}

// 3. Try with POST request instead
console.log("\n3️⃣  Testing: POST /process-instances/search");
res = await fetch(`${config.baseUrl}/process-instances/search`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${access_token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    filter: {
      variables: [{ name: "applicationId", value: "TEST-123" }]
    }
  }),
});
console.log(`Status: ${res.status}`);
const searchBody = await res.text();
console.log(`Response length: ${searchBody.length}`);
if (res.ok) {
  try {
    const json = JSON.parse(searchBody);
    console.log(`Found ${json.items?.length || 0} instances`);
    if (json.items?.length > 0) {
      console.log("First result:", JSON.stringify(json.items[0], null, 2));
    }
  } catch (e) {
    console.log("Response:", searchBody.substring(0, 500));
  }
} else {
  console.log("Error:", searchBody.substring(0, 300));
}
