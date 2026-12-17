import { useState } from "react";
import "./youtube.css";

/** A thumbnail that becomes the player when pressed, so nothing from YouTube's player loads until it is wanted. */
export default function YouTube({ id }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="yt-card" contentEditable={false} onClick={(e) => e.stopPropagation()}>
      {playing
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`} title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : <button type="button" aria-label="Play YouTube video" onMouseDown={(e) => e.preventDefault()} onClick={() => setPlaying(true)}>
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" />
          <span aria-hidden="true">▶</span>
        </button>}
    </div>
  );
}
