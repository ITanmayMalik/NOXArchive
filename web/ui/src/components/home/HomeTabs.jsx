import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/** Legacy home-tabs nav with its sliding underline (--ind-x / --ind-w), measured from the Overview tab. */
export default function HomeTabs() {
  const ref = useRef(null);
  const [ind, setInd] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const active = ref.current?.querySelector('[aria-current="page"]');
      if (active) setInd({ x: active.offsetLeft, w: active.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return (
    <nav ref={ref} className="home-tabs has-indicator" aria-label="Workspace shortcuts" style={{ position: "relative", "--ind-x": `${ind.x}px`, "--ind-w": `${ind.w}px` }}>
      <Link to="/home" aria-current="page">Overview</Link>
      <Link to="/projects">Projects</Link>
      <Link to="/docs">Docs</Link>
      <Link to="/chats">Conversations</Link>
    </nav>
  );
}
