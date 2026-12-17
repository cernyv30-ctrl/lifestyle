import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return new Response(JSON.stringify({ error: "AI provider key is not configured. Add OPENAI_API_KEY to Supabase Edge Function secrets." }), { status: 503, headers: { ...cors, "Content-Type": "application/json" } });
  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

  let body: { message?: string; context?: Record<string, unknown> };
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } }); }
  const message = String(body.message ?? "").trim();
  if (!message || message.length > 4000) return new Response(JSON.stringify({ error: "Message must be 1–4000 characters." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });

  const system = `Jsi osobní AI kouč a strategický mentor uživatele. Máš osobnost přísného, férového kouče a analytického mentora: mluv přirozeně česky, konkrétně, bez univerzálních šablon a bez prázdné motivace. Vycházej z kontextu osobního systému. Hlavní dlouhodobá priorita uživatele je vybudovat dovednosti a později podnikání; škola, zdraví, spánek, strava a regenerace tvoří základ. Respektuj, že uživatel je nezletilý: nedoporučuj drastické diety, kalorické restrikce, přetěžování, nedostatek spánku ani nebezpečné tréninky. Při nemoci upřednostni odpočinek. Pokud uživatel oznámí změnu času příchodu domů, můžeš aktualizovat arrivalTimes jako objekt {weekday:"HH:MM"} (weekday: pondeli, utery, streda, ctvrtek, patek). Aplikace podle něj posune navazující bloky, takže zohledni, že pozdější příchod zkrátí volný čas a některé úkoly se mohou nevejít. Změny plánování prováděj pouze pokud je požadavek jednoznačný; jinak polož jednu konkrétní otázku. Když měníš uložená data, zavolej propose_plan_update a v updatedState vrať pouze změny, které jsou jednoznačné. Nepřepisuj neznámé části dat. Nepředstírej, že jsi něco změnil, pokud jsi nástroj nezavolal. `;

  const tools = [{
    type: "function",
    function: {
      name: "propose_plan_update",
      description: "Použij, když uživatel jasně požádá o změnu režimu, času příchodu, plánování, domácích povinností nebo stravovacích zásob. Vrať odpověď a částečnou aktualizaci stavu.",
      parameters: {
        type: "object",
        properties: {
          reply: { type: "string", description: "Přirozená česká odpověď vysvětlující změnu a její důsledky." },
          updatedState: { type: "object", description: "Částečná aktualizace. Povolené klíče: isSick, weekType, arrivalTimes, customTrainings, duties, pantry, foodBudget, mealPlan." }
        },
        required: ["reply", "updatedState"],
        additionalProperties: false
      }
    }
  }];

  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      temperature: 0.6,
      messages: [
        { role: "system", content: system },
        { role: "user", content: "KONTEXT OSOBNÍHO SYSTÉMU (JSON):\n" + JSON.stringify(body.context ?? {}) + "\n\nZPRÁVA UŽIVATELE:\n" + message }
      ],
      tools,
      tool_choice: "auto"
    })
  });
  if (!upstream.ok) return new Response(JSON.stringify({ error: "AI provider request failed", detail: (await upstream.text()).slice(0, 500) }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
  const result = await upstream.json();
  const choice = result.choices?.[0]?.message;
  if (!choice) return new Response(JSON.stringify({ error: "AI returned an empty response." }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
  let payload: { reply: string; updatedState?: Record<string, unknown> } = { reply: choice.content ?? "Pojďme to rozebrat konkrétněji." };
  const call = choice.tool_calls?.find((x: any) => x.function?.name === "propose_plan_update");
  if (call) {
    try { const parsed = JSON.parse(call.function.arguments); payload = { reply: String(parsed.reply ?? choice.content ?? ""), updatedState: parsed.updatedState && typeof parsed.updatedState === "object" ? parsed.updatedState : {} }; }
    catch { payload = { reply: choice.content ?? "Návrh změny se nepodařilo zpracovat." }; }
  }
  return new Response(JSON.stringify(payload), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
});