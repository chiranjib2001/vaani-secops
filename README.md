# Vaani SecOps

Vaani helps a demo operator understand software findings and choose an owner response. The four assets, addresses, versions, findings and owner teams are synthetic. The demo has no network scanner, live targets, or calling and notification integrations.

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
2. With Gemini enabled, click **Mic**, say the question, then click **Stop**. Vaani sends a short clip to Gemini for transcription and reads the reply aloud. Turn on **Speak text replies** to hear answers to typed questions too.
3. Review the evidence and choose **Call owner**. Say or type **“yes”**, or click **Confirm simulation**, to log the simulated call. Vaani confirms completion in chat. **Cancel** dismisses the response.
4. Inspect **app-02** and confirm **Notify owner** for the medium finding. Compare with **db-01**, which has no open finding.

“Hi Vaani” works as a greeting after pressing Mic. Activity is local to the current page and clears on refresh. The service does not save audio recordings or transcripts. Use the demo with fictional examples only.

Choose **Add asset** or say **“Add an asset.”** Vaani asks for a hostname, a demo IP address, an asset type, an owner team, and software names with versions. Review the preview and say **“save”** or click **Save asset**. The record is stored in this browser's database, survives refresh, and appears as **Unassessed**. Each browser has its own added assets. The demo accepts addresses from 192.0.2.0/24, 198.51.100.0/24, and 203.0.113.0/24.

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
  --min-instances=0 --max-instances=1 --timeout=30 \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=$PROJECT"
```

Skip service account creation on subsequent deployments. Project policy must permit [public access](https://docs.cloud.google.com/run/docs/authenticating/public). Open the resulting HTTPS URL in a private browser window, send a text question, record a voice question, and confirm both simulated responses. Verify the chat displays **Vaani · Gemini** when the model answers.

Cloud Run uses its service identity to call [Gemini 3.5 Flash on Agent Platform](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash). The server limits clips to eight seconds in the client and limits submitted payload size, output tokens and model requests per process. The process limit resets when a Cloud Run instance restarts. Before public release, configure a [service spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) for Agent Platform where available. The existing project billing shutdown is scheduled separately.

To use the [Chirp 3 HD Aoede voice](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd), enable the Cloud Text-to-Speech API on the project and set `VAANI_CLOUD_VOICE=true` on the service. The runtime identity needs permission to consume the API in the project. If cloud speech is unavailable, Vaani uses a matching browser voice. Cloud synthesis is requested only for spoken replies and shares the per-process Gemini request limit.

## Submission and repository

Submit the public Cloud Run URL, the public GitHub repository, a 1–2 minute video, the final PDF deck, the prototype brief and the build journey. Keep the deck private unless you intend to publish it with the code. The walkthrough can show an asset, one voice question, the owner approval, and the resulting audit entry in that order.
