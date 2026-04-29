import fetch from "node-fetch";
import fs from "fs";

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

// Get token
const tokenRes = await fetch(config.oauthUrl, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: `client_id=${config.clientId}&client_secret=${config.clientSecret}&audience=zeebe.camunda.io&grant_type=client_credentials`,
});

const { access_token } = await tokenRes.json();
console.log("✅ Token obtained\n");

// Try different filter approaches
const testCases = [
  { name: "Filter by correlationKey field", filter: { correlationKey: "test-uuid" } },
  { name: "Filter by variables (correlationKey)", filter: { variables: [{ name: "correlationKey", value: "test-uuid" }] } },
  { name: "Filter by state (sanity check)", filter: { state: "ACTIVE" } },
];

for (const test of testCases) {
  console.log(`\n📡 Testing: ${test.name}`);
  const res = await fetch(`${config.baseUrl}/process-instances/search`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ filter: test.filter })
  });
  
  console.log(`Status: ${res.status}`);
  const json = await res.json();
  if (res.ok) {
    console.log(`Found ${json.items?.length || 0} items`);
  } else {
    console.log(`Error: ${json.detail || json.message}`);
  }
}
