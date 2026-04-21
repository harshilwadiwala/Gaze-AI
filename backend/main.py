from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
import os
import httpx

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"ok": True}

# Initialize OpenAI client with error handling
try:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise ValueError("OPENAI_API_KEY environment variable not set")
    
    # Try different client initialization approaches
    try:
        client = OpenAI(api_key=api_key)
    except TypeError:
        # Fallback for Python 3.14 compatibility
        http_client = httpx.Client()
        client = OpenAI(api_key=api_key, http_client=http_client)
    
    print("OpenAI client initialized successfully")
except Exception as e:
    print(f"Failed to initialize OpenAI client: {e}")
    client = None


@app.post("/summarize")
async def summarize(audio: UploadFile = File(...)):
    if not client:
        raise HTTPException(status_code=500, detail="OpenAI client not initialized - check API key and server logs")

    if not audio:
        raise HTTPException(status_code=400, detail="Audio file missing")

    try:
        print(f"Received audio file: {audio.filename}, content_type: {audio.content_type}")
        transcript = await _transcribe_audio(audio)
        print(f"Transcription successful: {transcript[:100]}...")
        summary = await _summarize_transcript(transcript)
        print(f"Summary successful: {summary}")
        return {"summary": summary}
    except Exception as exc:
        print(f"Error in summarize: {type(exc).__name__}: {str(exc)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {str(exc)}") from exc


async def _transcribe_audio(audio: UploadFile) -> str:
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    # Whisper API
    result = client.audio.transcriptions.create(
        model="whisper-1",
        file=(audio.filename, audio_bytes, audio.content_type or "audio/webm"),
    )
    return result.text


async def _summarize_transcript(transcript: str) -> list[str]:
    if not transcript.strip():
        return ["No speech detected in audio."]

    prompt = (
        "Summarize the following transcript into 5-7 concise bullet points. "
        "Return only bullet points without extra text.\n\n"
        f"Transcript:\n{transcript}"
    )

    completion = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
    )

    content = completion.choices[0].message.content or ""
    bullets = [line.strip("- ") for line in content.splitlines() if line.strip()]
    return bullets[:7]
