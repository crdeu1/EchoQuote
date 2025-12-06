from openai import OpenAI
from dotenv import load_dotenv
import os
import time

# Works for smaller files, seems to hit timeout for longer than 8 minutes 22 seconds (25MB limit?)


load_dotenv()
API_KEY = os.environ.get("OPENAI-API-KEY")
client = OpenAI(api_key=API_KEY)

audio_path = "2-minutes.mp3"

with open(audio_path, "rb") as audio_file:
    start = time.perf_counter()
    transcript = client.audio.transcriptions.create(
        model="gpt-4o-transcribe",
        file=audio_file,
        chunking_strategy="auto",
    )
    end = time.perf_counter()

print(f"Transcription took {end - start:.2f} seconds")

output_filename = "2-minutes"
with open(output_filename, "w", encoding="utf-8") as f:
    f.write(transcript.text)

print(f"Full transcript saved to: {output_filename}")
print("Transcript length (characters):", len(transcript.text))
