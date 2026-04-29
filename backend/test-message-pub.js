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

console.log("📡 Testing Camunda message publication response...\n");
console.log("Config:", { baseUrl: config.baseUrl, oauthUrl: config.oauthUrl });

// Get token
const tokenRes = await fetch(config.oauthUrl, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: `client_id=${config.clientId}&client_secret=${config.clientSecret}&audience=zeebe.camunda.io&grant_type=client_credentials`,
});

if (!tokenRes.ok) {
  console.error("❌ OAuth failed:", await tokenRes.text());
  process.exit(1);
}

const { access_token } = await tokenRes.json();
console.log("✅ OAuth token obtained\n");

// Publish message
const msgRes = await fetch(`${config.baseUrl}/messages/publication`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${access_token}`,
  },
  body: JSON.stringify({
    name: "msg-b2b-application-received",
    variables: {
      applicationId: "TEST-APP-001",
      customerId: "B2B-TEST-001",
      submittedAt: new Date().toISOString(),
    },
  }),
});

console.log("📥 Message publication response:");
console.log("Status:", msgRes.status);
console.log("Headers:", Object.fromEntries(msgRes.headers));

const body = await msgRes.text();
console.log("\n📄 Response body:");
console.log(body);

if (msgRes.ok) {
  try {
    const json = JSON.parse(body);
    console.log("\n✅ Parsed response:");
    console.log(JSON.stringify(json, null, 2));
  } catch (e) {
    console.log("(not JSON)");
  }
}
