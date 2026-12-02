import asyncio
import json
import sys
from pathlib import Path

import edge_tts


async def main() -> None:
    request = json.load(sys.stdin)
    text = request.get("text", "")
    voice = request["voice"]
    rate = request.get("rate", "+0%")
    pitch = request.get("pitch", "+0Hz")
    output = Path(request["output"])

    if not isinstance(text, str) or not text.strip():
        raise ValueError("Narasi kosong")

    output.parent.mkdir(parents=True, exist_ok=True)
    # edge-tts internally splits long text into byte-sized service chunks.
    communicator = edge_tts.Communicate(
        text=text,
        voice=voice,
        rate=rate,
        pitch=pitch,
    )
    await communicator.save(str(output))


if __name__ == "__main__":
    asyncio.run(main())