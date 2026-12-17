import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // The user's existing Supabase secret is named exactly "Gemini_key".
  // Keep the uppercase alias as a convenient alternative.
  const apiKey = Deno.env.get("Gemini_key") ?? Deno.env.get("gemini_key") ??
    Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return json({
      error: 'Gemini key is not configured. Add the Supabase Edge Function secret "Gemini_key".',
    }, 503);
  }

  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) {
    return json({ error: "Authentication required" }, 401);
  }

  let body: {
    message?: string;
    context?: Record<string, unknown>;
    history?: Array<{ role: string; content: string }>;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const message = String(body.message ?? "").trim();
  if (!message || message.length > 4000) {
    return json({ error: "Message must be 1–4000 characters." }, 400);
  }

  const system = `Jsi osobní AI kouč a strategický mentor. Máš osobnost přísného, férového kouče a analytického mentora: mluv přirozeně česky, konkrétně, bez univerzálních šablon a bez prázdné motivace. Vycházej z kontextu osobního systému i historie konverzace. Hlavní dlouhodobá priorita uživatele je vybudovat dovednosti a později podnikání; škola, zdraví, spánek, strava a regenerace tvoří základ. Respektuj, že uživatel je nezletilý: nedoporučuj drastické diety, kalorické restrikce, přetěžování, nedostatek spánku ani nebezpečné tréninky. Při nemoci upřednostni odpočinek. Pokud uživatel oznámí změnu času příchodu domů, můžeš aktualizovat arrivalTimes jako objekt {weekday:"HH:MM"} (weekday: pondeli, utery, streda, ctvrtek, patek). Aplikace podle něj posune navazující bloky, takže zohledni, že pozdější příchod zkrátí volný čas a některé úkoly se mohou nevejít. Změny plánování prováděj pouze pokud je požadavek jednoznačný; jinak polož jednu konkrétní otázku. Když měníš uložená data, použij propose_plan_update a v updatedState vrať pouze jednoznačné změny. Nepřepisuj neznámé části dat. Nepředstírej, že jsi něco změnil, pokud jsi změnu nenavrhl.`;

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m) =>
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string"
    )
    .slice(-12)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.slice(0, 4000) }],
    }));

  while (history.length && history[0].role !== "user") history.shift();

  const contents = [
    ...history,
    { role: "user", parts: [{ text: message }] },
  ];

  const functionDeclaration = {
    name: "propose_plan_update",
    description: "Použij, když uživatel jasně požádá o změnu režimu, času příchodu, plánování, domácích povinností nebo stravovacích zásob. Vrať přirozenou odpověď a částečnou aktualizaci stavu.",
    parameters: {
      type: "OBJECT",
      properties: {
        reply: {
          type: "STRING",
          description: "Přirozená česká odpověď vysvětlující změnu a její důsledky.",
        },
        updatedState: {
          type: "OBJECT",
          description: "Částečná aktualizace stavu. Vyplň jen to, co se opravdu mění.",
          properties: {
            isSick: { type: "BOOLEAN", description: "Režim nemoc zapnut/vypnut." },
            weekType: { type: "STRING", enum: ["odd", "even"], description: "Lichý (odd) nebo sudý (even) týden." },
            arrivalTimes: {
              type: "OBJECT",
              description: "Čas příchodu domů, HH:MM.",
              properties: {
                pondeli: { type: "STRING" },
                utery: { type: "STRING" },
                streda: { type: "STRING" },
                ctvrtek: { type: "STRING" },
                patek: { type: "STRING" },
              },
            },
            customTrainings: {
              type: "OBJECT",
              description: "Čas tréninku, např. 17:00–18:30.",
              properties: {
                pondeli: { type: "STRING" },
                ctvrtek: { type: "STRING" },
              },
            },
            pantry: { type: "STRING" },
            foodBudget: { type: "STRING" },
            mealPlan: { type: "STRING" },
          },
        },
      },
      required: ["reply", "updatedState"],
    },
  };

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    encodeURIComponent(apiKey);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: system + "\n\nKONTEXT OSOBNÍHO SYSTÉMU (JSON):\n" +
              JSON.stringify(body.context ?? {}),
          }],
        },
        contents,
        tools: [{ functionDeclarations: [functionDeclaration] }],
        toolConfig: {
          functionCallingConfig: { mode: "AUTO" },
        },
        generationConfig: { temperature: 0.6 },
      }),
    });
  } catch {
    return json({ error: "Nepodařilo se spojit s Gemini API. Zkus to prosím znovu." }, 502);
  }

  if (!upstream.ok) {
    const detail = (await upstream.text()).slice(0, 700);
    return json({ error: "Gemini API request failed", detail }, 502);
  }

  const result = await upstream.json();
  const parts = result.candidates?.[0]?.content?.parts ?? [];
  if (!parts.length) {
    return json({ error: "Gemini returned an empty response." }, 502);
  }

  const functionCall = parts.find((part: any) =>
    part.functionCall?.name === "propose_plan_update"
  )?.functionCall;

  if (functionCall) {
    const args = functionCall.args ?? {};
    return json({
      reply: String(args.reply ?? "Připravil jsem návrh změny plánu."),
      updatedState:
        args.updatedState && typeof args.updatedState === "object"
          ? args.updatedState
          : {},
    });
  }

  const reply = parts
    .filter((part: any) => typeof part.text === "string")
    .map((part: any) => part.text)
    .join("\n")
    .trim();

  return json({ reply: reply || "Pojďme to rozebrat konkrétněji." });
});
