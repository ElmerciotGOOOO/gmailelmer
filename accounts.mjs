import { getStore } from "@netlify/blobs";

const STORE_NAME = "gmail-tracker";
const KEY = "accounts";

async function getAccounts(store) {
    const raw = await store.get(KEY);
    if (!raw) return [];
    try {
        return JSON.parse(raw);
    } catch {
        return [];
    }
}

async function saveAccounts(store, accounts) {
    await store.set(KEY, JSON.stringify(accounts));
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

function jsonRes(statusCode, body) {
    return new Response(JSON.stringify(body), {
        statusCode,
        headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        }
    });
}

export default async (req, context) => {
    // Handle CORS preflight
    if (req.method === "OPTIONS") {
        return jsonRes(200, { ok: true });
    }

    const store = getStore(STORE_NAME);
    const url = new URL(req.url);
    // Extract ID from path like /api/accounts/abc123
    const pathParts = url.pathname.replace(/^\/api\//, "").split("/").filter(Boolean);
    const accountId = pathParts.length > 1 ? pathParts[1] : null;

    // GET /api/accounts
    if (req.method === "GET") {
        const accounts = await getAccounts(store);
        return jsonRes(200, accounts);
    }

    // POST /api/accounts
    if (req.method === "POST") {
        const { email, date, time } = await req.json();
        if (!email || !date || !time) {
            return jsonRes(400, { error: "Faltan campos" });
        }
        const accounts = await getAccounts(store);
        const account = {
            id: generateId(),
            email,
            date,
            time,
            createdAt: new Date().toISOString()
        };
        accounts.push(account);
        await saveAccounts(store, accounts);
        return jsonRes(200, account);
    }

    // PUT /api/accounts/:id
    if (req.method === "PUT" && accountId) {
        const { email, date, time } = await req.json();
        const accounts = await getAccounts(store);
        const acc = accounts.find(a => a.id === accountId);
        if (!acc) {
            return jsonRes(404, { error: "Cuenta no encontrada" });
        }
        if (email) acc.email = email;
        if (date) acc.date = date;
        if (time) acc.time = time;
        await saveAccounts(store, accounts);
        return jsonRes(200, acc);
    }

    // DELETE /api/accounts/:id
    if (req.method === "DELETE" && accountId) {
        let accounts = await getAccounts(store);
        accounts = accounts.filter(a => a.id !== accountId);
        await saveAccounts(store, accounts);
        return jsonRes(200, { ok: true });
    }

    return jsonRes(405, { error: "Metodo no permitido" });
};

export const config = {
    path: "/api/*"
};
