# Vaani SecOps

Vaani helps an operator understand inventory findings and choose an owner response. The starter records are illustrative, and owner responses are simulated.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:8080. The local text mode uses the inventory directly. To try Gemini locally with Google Cloud CLI access, set `GOOGLE_CLOUD_PROJECT` and supply a short-lived access token using `VAANI_ACCESS_TOKEN` in your shell. Keep tokens out of files and Git.

## Operator manual

1. Click **edge-01** to see its address, owner, installed software and the critical finding. Ask **“Hi Vaani, why does edge-01 need attention?”**
2. With Gemini enabled, allow microphone access when your browser asks. **Speak text replies** and **Hands-free** start enabled. Vaani listens again after reading a reply, submits the question when you pause, and stops listening after 30 seconds without speech.
3. Review the evidence and choose **Call owner**. Say or type **“yes”**, or click **Confirm simulation**, to log the simulated call. Vaani confirms completion in chat. **Cancel** dismisses the response.
4. Inspect **app-02** and confirm **Notify owner** for the medium finding. Compare with **db-01**, which has no open finding.

“Hi Vaani” works as a greeting. Vaani detects the operator’s language, including Malayalam and Hindi, and speaks the reply in that language. The chat displays supported Indian scripts in Latin letters, so Malayalam is shown as Manglish and Hindi as Roman Hindi. You can also request a language explicitly, for example “What are the assets in Malayalam?”

Use **New chat** to start a separate conversation. The **Previous conversations** selector opens saved conversations in read-only mode, up to 20 sessions in the same browser profile. History contains chat text and source links. It does not use IP addresses or store audio recordings, and it does not sync between devices. Response activity resets on refresh.

Choose **Add asset** or say **“Add an asset.”** Vaani asks for a hostname, IP address, asset type, owner team, OS and version, and software names with versions where available. Review the preview and say **“save”** or click **Save asset**. The record is stored in this browser's database, survives refresh, and appears as **Unassessed**. Inventory entry accepts addresses from 192.0.2.0/24, 198.51.100.0/24, and 203.0.113.0/24.

Ask **“Trending vulnerabilities”** and choose **CISA KEV** or **Google Search**. Vaani summarizes the products and CVE IDs, then asks which item to explain. Select a CVE, name it, or ask about the first, second, or third result. If Google Search returns no verifiable results, Vaani identifies CISA KEV as the source of the fallback summary. Confirm affected ranges and package builds in the linked vendor advisories.

## Deploy on Google Cloud

Clone the source repository into Cloud Shell or upload a source archive there and extract it. Run the deployment from the directory containing the Dockerfile and lockfile. The person deploying needs permission to enable APIs, manage the service identity, and deploy Cloud Run. Follow the [source deployment guide](https://docs.cloud.google.com/run/docs/deploying-source-code) for the Cloud Build identity setup if the project has not deployed from source before.

```sh
PROJECT=vaaniops-secops-demo
RUNTIME="vaani-runtime@${PROJECT}.iam.gserviceaccount.com"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com --project="$PROJECT"
gcloud iam service-accounts create vaani-runtime --display-name="Vaani demo runtime" --project="$PROJECT"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$RUNTIME" --role=roles/aiplatform.user
gcloud run deploy vaani-secops --project="$PROJECT" --region=asia-south1 --source=. \
  --service-account="$RUNTIME" --no-invoker-iam-check \
  --min-instances=0 --max-instances=1 --timeout=120 \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=$PROJECT"
```

Skip service account creation on subsequent deployments. Project policy must permit [public access](https://docs.cloud.google.com/run/docs/authenticating/public). Open the resulting HTTPS URL in a private browser window, send a text question, record a voice question, and confirm both simulated responses. Verify the chat displays **Vaani · Gemini** when the model answers.

Cloud Run uses its service identity to call [Gemini 3.5 Flash on Agent Platform](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash). [Gemini 3.5 Transcribe](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-transcribe) converts ordinary voice questions to text, with a bounded Flash fallback. Inventory and workflow questions can be answered directly after transcription. [Flash-Lite](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite) handles other voice replies and structured asset intake. The client limits recordings to eight seconds. The server limits payload size, output tokens and model requests per process. The process limit resets when a Cloud Run instance restarts. Before public release, configure a [service spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) for Agent Platform where available. The existing project billing shutdown is scheduled separately.

To use the [Chirp 3 HD Aoede voice](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd), enable the Cloud Text-to-Speech API on the project and set `VAANI_CLOUD_VOICE=true` on the service. The runtime identity needs permission to consume the API in the project. If cloud speech is unavailable, Vaani uses a matching browser voice when one is available. Cloud synthesis is requested only for spoken replies and has a separate per-process request limit.

## Submission and repository

Submit the public Cloud Run URL, the public GitHub repository, a 1–2 minute video, the final PDF deck, the prototype brief and the build journey. Keep the deck private unless you intend to publish it with the code. The walkthrough can show an asset, one voice question, the owner approval, and the resulting audit entry in that order.
