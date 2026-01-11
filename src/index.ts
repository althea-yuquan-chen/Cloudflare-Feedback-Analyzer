/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

// export default {
// 	async fetch(request, env, ctx): Promise<Response> {
// 		return new Response('Hello World!');
// 	},
// } satisfies ExportedHandler<Env>;


/**
 * AI Feedback Analyzer
 * A Full-stack Cloudflare Worker using D1 Database and Workers AI.
 */

export interface Env {
  feedback_db: D1Database;
  AI: Ai;
}


export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // 1. Serve Frontend Page (GET /)
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(getHTML(), {
        headers: { "Content-Type": "text/html;charset=UTF-8" },
      });
    }

    // 2. Fetch Feedback History (GET /api/feedbacks)
    // Retrieves all stored feedbacks from the D1 database
    if (request.method === "GET" && url.pathname === "/api/feedbacks") {
      const { results } = await env.feedback_db.prepare(
        "SELECT * FROM feedbacks ORDER BY created_at DESC"
      ).all();
      return Response.json(results);
    }

    // 3. Process and Analyze Feedback (POST /api/feedbacks)
    // Analyzes sentiment using AI and saves to database
    if (request.method === "POST" && url.pathname === "/api/feedbacks") {
      const { content, source } = await request.json() as { content: string, source: string };
      
      if (!content) {
        return new Response("Missing content", { status: 400 });
      }

      // Run Sentiment Analysis
      const aiResponse: any = await env.AI.run(
		"@cf/meta/llama-3-8b-instruct",
		{
			messages: [
			{ role: "system", content: `You are a product analyst. Analyze the feedback and return ONLY a JSON object with these keys: 
                        "sentiment" (POSITIVE, NEGATIVE, or NEUTRAL), 
                        "category" (Bug, Feature, UI/UX, or General).
						Return ONLY JSON object with no other greetings or closing.` },
			{ role: "user", content: content }
			]
		}
	  );
      
      // Determine sentiment label (e.g., POSITIVE or NEGATIVE)
      // const sentiment = aiResponse.response.trim().toUpperCase();

	  let analysis = { sentiment: "NEUTRAL", category: "General" };
	  try {
		const rawResponse = aiResponse.response;
		const jsonMatch = rawResponse.match(/\{[\s\S]*\}/); 
		if (jsonMatch) {
			const parsed = JSON.parse(jsonMatch[0]);
			analysis.sentiment = (parsed.sentiment || "NEUTRAL").toUpperCase();
			analysis.category = parsed.category || "General";
		}
	  } catch (e) {
		console.error("Failed to parse AI response:", e);
	  }

      // Save the content and AI result to D1
      await env.feedback_db.prepare(
        "INSERT INTO feedbacks (content, sentiment, source, category) VALUES (?, ?, ?, ?)"
      ).bind(content, analysis.sentiment, source || 'Web-UI', analysis.category).run();

      return Response.json({ status: "success" });
    }


	// 4. Generate Weekly Insights (GET /api/insights)
    // Fetches recent feedback and uses AI to summarize themes
    if (request.method === "GET" && url.pathname === "/api/insights") {
      // Get feedback from the last 7 days
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { results } = await env.feedback_db.prepare(
        "SELECT content FROM feedbacks WHERE created_at >= ? ORDER BY created_at DESC"
      ).bind(sevenDaysAgo).all();

      if (results.length === 0) {
        return Response.json({ summary: "No new feedback this week.", top_words: [] });
      }

      const allFeedbackContent = results.map(row => row.content).join("\n");

      // AI to summarize themes and identify top words
      const aiResponse: any = await env.AI.run(
        "@cf/meta/llama-3-8b-instruct",
        {
          messages: [
            { 
              role: "system", 
              content: `You are a product manager assistant. Summarize the key themes from the following user feedbacks (max 100 words). 
                        Also, identify the 5 most frequent and important keywords. 
                        Return ONLY a JSON object: {"summary": "...", "top_words": ["word1", "word2", "word3", "word4", "word5"]}. 
                        No other text or markdown.` 
            },
            { role: "user", content: `Here is the week's feedback:\n${allFeedbackContent}` }
          ]
        }
      );

      let insights = { summary: "Could not generate summary.", top_words: [] };
      try {
        const jsonMatch = aiResponse.response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          insights = JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
        console.error("Failed to parse AI insights response:", e);
      }

      return Response.json(insights);
    }

    // Default 404 for unknown routes
    return new Response("Not Found", { status: 404 });

    // Default 404 for unknown routes
    return new Response("Not Found", { status: 404 });
  },
};


/**
 * Frontend HTML Template
 * Includes CSS for styling and JavaScript for API interactions
 */
// function getHTML() {
//   return `
//   <!DOCTYPE html>
//   <html lang="en">
//   <head>
//     <meta charset="UTF-8">
//     <title>Cloudflare Feedback Hub</title>
//     <meta name="viewport" content="width=device-width, initial-scale=1">
//     <style>
//       body { font-family: -apple-system, system-ui, sans-serif; max-width: 600px; margin: 40px auto; padding: 20px; line-height: 1.6; background: #f4f7f9; }
//       .card { background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
//       h2 { color: #2d3748; margin-top: 0; display: flex; align-items: center; gap: 10px; }
//       textarea { width: 100%; height: 100px; padding: 12px; border: 1px solid #cbd5e0; border-radius: 8px; box-sizing: border-box; font-size: 16px; margin-bottom: 10px; }
//       button { background: #3182ce; color: white; border: none; padding: 12px 20px; border-radius: 6px; cursor: pointer; font-size: 16px; width: 100%; font-weight: bold; transition: background 0.2s; }
//       button:hover { background: #2b6cb0; }
//       .feedback-list { margin-top: 30px; }
//       .feedback-item { background: #fff; padding: 15px; border-radius: 8px; margin-top: 15px; border: 1px solid #e2e8f0; border-left: 5px solid #cbd5e0; }
//       .POSITIVE { border-left-color: #48bb78; }
//       .NEGATIVE { border-left-color: #f56565; }
// 	  .NEUTRAL { border-left-color: #a0aec0; }
//       .sentiment-tag { font-size: 11px; font-weight: bold; padding: 3px 10px; border-radius: 20px; float: right; text-transform: uppercase; }
//       .tag-pos { background: #c6f6d5; color: #22543d; }
//       .tag-neg { background: #fed7d7; color: #822727; }
// 	  .tag-neu { background: #e2e8f0; color: #4a5568; }
//       .timestamp { color: #a0aec0; font-size: 12px; display: block; margin-top: 8px; }
//     </style>
//   </head>
//   <body>
//     <div class="card">
//       <h2>🧠 AI Feedback Analyzer</h2>
//       <textarea id="input" placeholder="Enter your feedback here... AI will analyze your mood!"></textarea>
//       <button id="submitBtn" onclick="submitFeedback()">Analyze & Save</button>
      
//       <div class="feedback-list" id="list">
//         <p style="text-align: center; color: #718096;">Loading history...</p>
//       </div>
//     </div>

//     <script>
//       // Fetch all feedbacks from the API and refresh the list
//       async function loadFeedbacks() {
//         try {
//           const res = await fetch('/api/feedbacks');
//           const data = await res.json();
//           const list = document.getElementById('list');
          
//           if (data.length === 0) {
//             list.innerHTML = '<p style="text-align: center; color: #718096;">No feedback yet. Be the first!</p>';
//             return;
//           }

//           list.innerHTML = data.map(item => {
// 			let tagClass = 'tag-neg'; // Default to negative
// 			if (item.sentiment === 'POSITIVE') tagClass = 'tag-pos';
// 			if (item.sentiment === 'NEUTRAL') tagClass = 'tag-neu';

// 			return \`
// 				<div class="feedback-item \${item.sentiment}">
// 				<span class="sentiment-tag \${tagClass}">
// 					\${item.sentiment}
// 				</span>
// 				<p style="margin: 0; color: #2d3748;">\${item.content}</p>
// 				<span class="timestamp">\${new Date(item.created_at).toLocaleString()}</span>
// 				</div>
// 			\`;
// 		}).join('');
//         } catch (err) {
//           console.error('Failed to load:', err);
//         }
//       }

//       // Submit feedback to the API
//       async function submitFeedback() {
//         const input = document.getElementById('input');
//         const btn = document.getElementById('submitBtn');
//         const content = input.value.trim();

//         if (!content) return alert('Please enter some text');

//         // Disable UI during processing
//         btn.disabled = true;
//         btn.innerText = 'Analyzing...';

//         try {
//           await fetch('/api/feedbacks', {
//             method: 'POST',
//             headers: { 'Content-Type': 'application/json' },
//             body: JSON.stringify({ content })
//           });
          
//           input.value = '';
//           await loadFeedbacks();
//         } catch (err) {
//           alert('Analysis failed. Please check your connection.');
//         } finally {
//           btn.disabled = false;
//           btn.innerText = 'Analyze & Save';
//         }
//       }

//       // Initial load
//       loadFeedbacks();
//     </script>
//   </body>
//   </html>
//   `;
// }

function getHTML() {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <title>Cloudflare Feedback Hub</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body { font-family: 'Inter', sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; background: #f8fafc; color: #1e293b; }
      .container { background: white; padding: 30px; border-radius: 16px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); }
      h1 { margin-top: 0; font-size: 24px; color: #f6821f; } /* Cloudflare Orange */
      textarea { width: 100%; height: 80px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 10px; font-size: 15px; }
      .controls { display: flex; gap: 10px; margin-bottom: 20px; }
      select, button { padding: 10px; border-radius: 6px; border: 1px solid #e2e8f0; }
      button { background: #f6821f; color: white; border: none; font-weight: 600; cursor: pointer; flex-grow: 1; }
      .feedback-card { padding: 15px; border: 1px solid #f1f5f9; border-radius: 8px; margin-top: 12px; position: relative; }
      .badge { font-size: 10px; font-weight: bold; padding: 2px 8px; border-radius: 4px; text-transform: uppercase; margin-right: 5px; }
      .POSITIVE { border-left: 4px solid #22c55e; }
      .NEGATIVE { border-left: 4px solid #ef4444; }
      .NEUTRAL { border-left: 4px solid #94a3b8; }
      .source-tag { background: #e0f2fe; color: #0369a1; }
      .cat-tag { background: #fef3c7; color: #92400e; }
	  .tag-pos { background: #dcfce7; color: #166534; }
	  .tag-neg { background: #fee2e2; color: #991b1b; }
	  .tag-neu { background: #f1f5f9; color: #475569; }
	  .insights-card { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 20px; margin-top: 25px; }
	  .insights-card h3 { color: #059669; margin-top: 0; }
	  .insights-card .tag { background: #d1fae5; color: #065f46; padding: 5px 10px; border-radius: 15px; font-size: 13px; margin-right: 8px; margin-bottom: 8px; display: inline-block; }
	  .insights-loading { text-align: center; color: #64748b; font-style: italic; margin-top: 15px; }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>🧡 Feedback Aggregator</h1>
      <textarea id="text" placeholder="Paste feedback from Discord, GitHub, or Email here..."></textarea>
      <div class="controls">
        <select id="source">
          <option value="Web-UI">Manual Entry</option>
          <option value="Discord">Discord</option>
          <option value="GitHub">GitHub Issue</option>
          <option value="Twitter">X/Twitter</option>
          <option value="Email">Customer Email</option>
        </select>
        <button onclick="submit()">Analyze & Aggregate</button>
      </div>
	  <button onclick="generateInsights()" style="background: #0ea5e9; margin-top: 15px;">📊 Generate Weekly Report</button>
		<div id="insights" class="insights-card" style="display: none;">
		<h3>Weekly Feedback Insights</h3>
		<p id="summaryText"></p>
		<div id="topWordsContainer"></div>
		<p class="insights-loading" id="insightsLoading" style="display: none;">Generating insights with AI...</p>
	  </div>
      <div id="list">Loading aggregated data...</div>
    </div>

    <script>
      async function load() {
		const res = await fetch('/api/feedbacks');
		const data = await res.json();
		document.getElementById('list').innerHTML = data.map(item => {
			let sentimentClass = 'tag-neu';
			if (item.sentiment === 'POSITIVE') sentimentClass = 'tag-pos';
			if (item.sentiment === 'NEGATIVE') sentimentClass = 'tag-neg';

			return \`
			<div class="feedback-card \${item.sentiment}">
				<div style="margin-bottom: 8px;">
				<span class="badge source-tag">\${item.source}</span>
				<span class="badge cat-tag">\${item.category}</span>
				<span class="badge \${sentimentClass}" style="float: right; margin-right: 0;">
					\${item.sentiment}
				</span>
				</div>
				<p style="margin: 0; font-size: 15px;">\${item.content}</p>
				<small style="color: #94a3b8; font-size: 11px;">\${new Date(item.created_at).toLocaleString()}</small>
			</div>
			\`;
		}).join('');
	  }

      async function submit() {
        const content = document.getElementById('text').value;
        const source = document.getElementById('source').value;
        if (!content) return;
        
        const btn = document.querySelector('button');
        btn.innerText = 'Extracting Themes...';
        btn.disabled = true;

        await fetch('/api/feedbacks', {
          method: 'POST',
          body: JSON.stringify({ content, source })
        });

        document.getElementById('text').value = '';
        btn.innerText = 'Analyze & Aggregate';
        btn.disabled = false;
        load();
      }
      load();

	async function generateInsights() {
		const insightsDiv = document.getElementById('insights');
		const summaryText = document.getElementById('summaryText');
		const topWordsContainer = document.getElementById('topWordsContainer');
		const insightsLoading = document.getElementById('insightsLoading');
		const insightsButton = document.querySelector('button[onclick="generateInsights()"]');

		insightsDiv.style.display = 'block';
		summaryText.innerText = '';
		topWordsContainer.innerHTML = '';
		insightsLoading.style.display = 'block';
		insightsButton.disabled = true;

		try {
			const res = await fetch('/api/insights');
			const data = await res.json();

			summaryText.innerText = data.summary;
			if (data.top_words && data.top_words.length > 0) {
			topWordsContainer.innerHTML = '<h4>Top Keywords:</h4>' + data.top_words.map(word => \`<span class="tag">\${word}</span>\`).join('');
			} else {
			topWordsContainer.innerHTML = '<p>No specific keywords identified.</p>';
			}
		} catch (err) {
			console.error("Failed to generate insights:", err);
			summaryText.innerText = "Error generating insights. Please try again later.";
		} finally {
			insightsLoading.style.display = 'none';
			insightsButton.disabled = false;
		}
	}

    </script>
  </body>
  </html>
  `;
}