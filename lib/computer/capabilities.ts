/**
 * What a project can need, and how the team gets it here. Built from what the 2025 Kiroween winners actually used (docs/KIROWEEN-WINNERS.md):
 * hand and face tracking (InteractionKit, Type To Death), 3D and GLB scenes (Splat-n-Treat, Haunted House Party, Necromaniac), text to speech
 * (Frankenbook, Ghost in The Code, Chimera), a fax line (Faxi), a flip phone (BlueKai), COBOL (DarkLedger), browser and editor extensions
 * (CAPS, GhostPipes, SpecterFlow), chains (Donutamagotchi), cloud services (WorldNotes, RumorNet) and mail (Champa, SpamRescue).
 *
 * Each need has, in the order a shinigami should try them: what OUR keys already give (always through this app's proxy, never the key itself),
 * free stand-ins that run with no key, and the services to ask the person a key for when no stand-in keeps the point of the project.
 * Names of shinigami are never here: the planner names a shinigami after the problem; this only says what exists.
 */
export interface Need {
  id: string;
  /** Words in a spec that mean this need. */
  signs: string[];
  /** Served by this app with our own keys, through /api/ai/<session>/... `on` names the env flags that must be present. */
  ours?: { what: string; on: string[] };
  /** Free, keyless ways to do it (browser APIs, open-source libraries, emulators, local servers in the VM). */
  standIns: string[];
  /** Real services worth a key from the person, with the env name to store it under and the API origin the relay may call. */
  askKey: { service: string; env: string; base: string; auth: "bearer" | `header:${string}` }[];
}

export const NEEDS: readonly Need[] = [
  { id: "llm", signs: ["openai", "gpt", "claude", "anthropic", "gemini", "llm", "chatbot", "ai assistant", "bedrock", "nova", "langchain"],
    ours: { what: "an OpenAI-compatible chat endpoint on our free model roster (Groq, Gemini, NVIDIA, OpenRouter): set the OpenAI SDK's baseURL and apiKey from AI PROXY", on: ["groq", "gemini", "nvidia", "openrouter"] },
    standIns: ["rule-based replies (an ELIZA-style script) when the AI part is decoration", "WebLLM in the browser for a tiny on-device model"],
    askKey: [{ service: "OpenAI", env: "OPENAI_API_KEY", base: "https://api.openai.com", auth: "bearer" }, { service: "Anthropic", env: "ANTHROPIC_API_KEY", base: "https://api.anthropic.com", auth: "header:x-api-key" }] },
  { id: "vision", signs: ["vision", "image understanding", "ocr", "handwriting", "screenshot", "read the image", "gemini vision"],
    ours: { what: "the same chat endpoint reads images: send image_url parts (data URLs) in a user message", on: ["gemini", "openrouter"] },
    standIns: ["Tesseract.js for OCR in the browser"], askKey: [] },
  { id: "search", signs: ["search the web", "web search", "news", "fact-check", "rag", "tavily", "exa"],
    ours: { what: "POST {\"query\"} to AI PROXY /search for cited web results (Tavily, Exa)", on: ["tavily", "exa"] }, standIns: ["a bundled JSON corpus for an offline demo"], askKey: [] },
  { id: "tts", signs: ["text to speech", "tts", "voice", "narrat", "elevenlabs", "polly", "speak"],
    standIns: ["the browser's speechSynthesis (Web Speech API): free, no key, many voices, pitch and rate for a spooky voice", "pre-recorded audio clips for fixed lines", "Piper TTS in WebAssembly for an offline neural voice"],
    askKey: [{ service: "ElevenLabs", env: "ELEVENLABS_API_KEY", base: "https://api.elevenlabs.io", auth: "header:xi-api-key" }, { service: "OpenAI TTS", env: "OPENAI_API_KEY", base: "https://api.openai.com", auth: "bearer" }] },
  { id: "stt", signs: ["speech to text", "voice command", "microphone", "transcrib", "whisper", "dictation"],
    standIns: ["the browser's SpeechRecognition (Chrome)", "Whisper in the browser with transformers.js", "a typed command box as the fallback input"],
    askKey: [{ service: "Deepgram", env: "DEEPGRAM_API_KEY", base: "https://api.deepgram.com", auth: "header:authorization" }] },
  { id: "image", signs: ["image generation", "generate images", "dall-e", "stable diffusion", "illustration", "portrait", "recraft", "midjourney"],
    standIns: ["procedural SVG or canvas art drawn in code", "openly licensed images from the Openverse API (no key) with attribution", "emoji and icon sets"],
    askKey: [{ service: "Stability AI", env: "STABILITY_API_KEY", base: "https://api.stability.ai", auth: "bearer" }, { service: "OpenAI Images", env: "OPENAI_API_KEY", base: "https://api.openai.com", auth: "bearer" }] },
  { id: "camera", signs: ["webcam", "camera", "hand tracking", "gesture", "mediapipe", "face mesh", "blink", "pose", "getusermedia"],
    // URLs checked 2026-11-24 (HTTP 200); the call shape is from Google's Hand Landmarker web guide
    standIns: ["MediaPipe Tasks Vision in the browser. RECIPE that works: 1) at page load call navigator.mediaDevices.getUserMedia({video:true}) FIRST and show the video, before anything else loads; 2) then import { FilesetResolver, HandLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs' (a <script type=module>), vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'), HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 }) (FaceLandmarker: .../face_landmarker/face_landmarker/float16/1/face_landmarker.task); 3) each requestAnimationFrame, when video.currentTime changed, detectForVideo(video, performance.now()) and draw the landmarks on a canvas over the video; 4) show a status line (camera on, model loading, hands seen) and the game, so it never looks empty while the model loads", "the camera tool to test it in the cloud with a recorded clip", "the preview link so the person tries it with their real webcam", "mouse or keyboard as a fallback control"], askKey: [] },
  { id: "3d", signs: ["3d", "three.js", "webgl", "glb", "gltf", "gaussian splat", "spz", "unity", "react three fiber", "babylon"],
    standIns: ["three.js from a CDN with GLTFLoader", "Khronos glTF sample models or a model built in code and exported with GLTFExporter", "Spark.js for Gaussian splats", "a Unity idea rebuilt as a three.js scene", "look at it in the cloud browser to check it renders"], askKey: [] },
  { id: "maps", signs: ["mapbox", "google maps", "globe", "map of", "geolocation", "leaflet", "geocod", "pin to a location"],
    standIns: ["MapLibre GL with a free tile style that needs no key (OpenFreeMap)", "Leaflet with OpenStreetMap tiles (follow its tile usage policy)", "a three.js globe with a public-domain earth texture", "Nominatim for geocoding at low volume"], askKey: [] },
  { id: "audio", signs: ["music", "sound", "ambient", "tone.js", "fmod", "howler", "synth", "audio"],
    standIns: ["Web Audio API or Tone.js generating sound in code (no copyrighted audio)", "CC0 sound effects"], askKey: [] },
  { id: "hardware", signs: ["fax", "flip phone", "kaios", "arduino", "sensor", "printer", "vr headset", "bluetooth", "usb", "raspberry", "smartwatch"],
    standIns: ["an emulator page that behaves like the device (a 240x320 KaiOS screen with D-pad keys; a fax sheet you draw or upload that comes back as a printable page)", "a simulated device behind the same interface the real one would have", "recorded input played back", "WebXR emulation for VR"],
    askKey: [{ service: "Telnyx (fax and phone)", env: "TELNYX_API_KEY", base: "https://api.telnyx.com", auth: "bearer" }, { service: "Twilio", env: "TWILIO_AUTH_TOKEN", base: "https://api.twilio.com", auth: "bearer" }] },
  { id: "runtime", signs: ["cobol", "pygame", "python desktop", "electron", "cli", "terminal app", "vs code extension", "chrome extension", "flutter", "java", "unity"],
    standIns: ["install the runtime in the VM if apt or npm has it (GnuCOBOL, a JDK) and show its output in a web page", "pygbag to run Pygame in the browser", "a web build of an Electron app", "xterm.js in the page for a CLI", "a Chrome extension's popup and content script loaded into a test page", "a VS Code webview served as a page", "Flutter's web build"], askKey: [] },
  { id: "data", signs: ["database", "postgres", "mongodb", "convex", "supabase", "firebase", "dynamodb", "s3", "storage", "cognito", "redis"],
    standIns: ["SQLite or a JSON file behind a small Node server in the VM", "IndexedDB or localStorage in the browser", "files under /workspace instead of a bucket"],
    askKey: [{ service: "Supabase", env: "SUPABASE_KEY", base: "https://supabase.co", auth: "bearer" }] },
  { id: "realtime", signs: ["multiplayer", "real-time", "websocket", "collaborat", "socket.io", "webrtc", "live cursors"],
    standIns: ["a WebSocket server (the ws package) in the VM", "BroadcastChannel between two tabs for a one-machine demo", "two tabs in the cloud browser to prove two people see the same state"], askKey: [] },
  { id: "auth", signs: ["login", "oauth", "gmail", "slack", "auth0", "clerk", "sign in with", "google calendar"],
    standIns: ["a demo account and fixture data that look like the real inbox or workspace", "a local mock OAuth flow"],
    askKey: [{ service: "Google OAuth client", env: "GOOGLE_CLIENT_ID", base: "https://www.googleapis.com", auth: "bearer" }] },
  { id: "mail", signs: ["email", "imap", "smtp", "inbox", "spam folder", "ses", "sendgrid"],
    standIns: ["a local SMTP and web inbox in the VM (npx maildev)", "a folder of .eml fixtures parsed as the inbox"],
    askKey: [{ service: "Resend", env: "RESEND_API_KEY", base: "https://api.resend.com", auth: "bearer" }] },
  { id: "chain", signs: ["blockchain", "base l2", "ethereum", "wallet", "wagmi", "viem", "usdc", "coinbase", "solidity"],
    standIns: ["a local chain in the VM (npx hardhat node) with test accounts", "a mock provider with the same calls"],
    askKey: [{ service: "an RPC provider (Alchemy)", env: "ALCHEMY_API_KEY", base: "https://base-sepolia.g.alchemy.com", auth: "bearer" }] },
  { id: "payments", signs: ["payment", "checkout", "stripe", "paypal", "subscription", "purchase"],
    standIns: ["a mock checkout that shows every step and never charges", "the person's own Stripe TEST key through the relay"],
    askKey: [{ service: "Stripe (test mode)", env: "STRIPE_TEST_KEY", base: "https://api.stripe.com", auth: "bearer" }] },
];

/** Pure. The needs a text mentions, in catalog order. */
export function needsIn(text: string): Need[] {
  const t = text.toLowerCase();
  return NEEDS.filter((n) => n.signs.some((s) => t.includes(s)));
}

/** Pure. Whether OUR side of a need is live with the flags that are on now. */
export const oursLive = (n: Need, on: (id: string) => boolean): boolean => !!n.ours && n.ours.on.some(on);

/** Pure. The catalog as prompt text: for each need, what is ours (only when live), the stand-ins, and whom to ask a key for. */
export function capabilityBrief(on: (id: string) => boolean, only?: readonly Need[]): string {
  return (only ?? NEEDS)
    .map((n) => {
      const ours = n.ours && oursLive(n, on) ? ` OURS: ${n.ours.what}.` : "";
      const keys = n.askKey.length ? ` KEY TO ASK FOR, last resort: ${n.askKey.map((k) => `${k.service} (${k.env})`).join(", ")}.` : "";
      return `- ${n.id}:${ours} FREE STAND-INS: ${n.standIns.join("; ")}.${keys}`;
    })
    .join("\n");
}

/** Pure. The relay entry for an env name the catalog knows, so a key the person gives can only be sent to that service's own API. */
export function relayFor(env: string): Need["askKey"][number] | null {
  for (const n of NEEDS) for (const k of n.askKey) if (k.env === env) return k;
  return null;
}
