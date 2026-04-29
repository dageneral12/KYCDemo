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

console.log("Testing /process-instances/search endpoint\n");

// Test 1: Basic search (no filter)
console.log("1️⃣  Request: POST /process-instances/search (empty body)");
let res = await fetch(`${config.baseUrl}/process-instances/search`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${access_token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({})
});
let json = await res.json();
console.log("Response:", JSON.stringify(json, null, 2));

// Test 2: Search with filter array
console.log("\n2️⃣  Request: POST /process-instances/search with filter");
res = await fetch(`${config.baseUrl}/process-instances/search`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${access_token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    filter: {
      variables: [
        { name: "applicationId", value: "TEST-123" }
      ]
    }
  })
});
json = await res.json();
console.log("Response:", JSON.stringify(json, null, 2));

// Test 3: Different filter structure (state-based)
console.log("\n3️⃣  Request: Search by state");
res = await fetch(`${config.baseUrl}/process-instances/search`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${access_token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    filter: {
      state: "ACTIVE"
    }
  })
});
json = await res.json();
console.log("Response:", JSON.stringify(json, null, 2));

// Test 4: Check documentation by querying invalid filter
console.log("\n4️⃣  Request: With invalid field to see error message");
res = await fetch(`${config.baseUrl}/process-instances/search`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${access_token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    invalidField: "test"
  })
});
json = await res.json();
console.log("Response:", JSON.stringify(json, null, 2));
