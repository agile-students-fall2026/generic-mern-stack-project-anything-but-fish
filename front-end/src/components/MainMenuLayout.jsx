import { useSoundEffects } from "./SoundEffects";
import { createContext, useContext, useLayoutEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import background from "../assets/main-screen/background.png";
import whiteLight from "../assets/main-screen/white-light.png";
import redLight from "../assets/main-screen/red-light.png";
import lineArt from "../assets/main-screen/line-art.png";
import "./MainScreen.css";

const homeCamera = { scale: 1, x: 50, y: 50, duration: 1200 };
const MenuCameraContext = createContext(null);

// Keep the artwork mounted so each route continues from the current camera position.
export function MainMenuScene() {
  const play = useSoundEffects();
  const [camera, setCamera] = useState(homeCamera);
  const { scale, x, y, duration = 1200 } = camera;

  function onZoom(event) {
    if (event.target === event.currentTarget && event.nativeEvent.propertyName === "transform") play("zoom");
  }

  return (
    <MenuCameraContext.Provider value={setCamera}>
      <div className="main-screen main-screen--background" aria-hidden="true">
        <div className="main-screen__canvas">
          <div className="main-screen__artwork">
            <div className="main-screen__scene" onTransitionRun={onZoom} style={{
              transform: `translate(${(1 - scale) * x}%, ${(1 - scale) * y}%) scale(${scale})`,
              transitionDuration: `${duration}ms`,
            }}>
              <img className="main-screen__layer" src={background} alt="" width="1500" height="3249" draggable={false} />
              <img className="main-screen__layer main-screen__white-light" src={whiteLight} alt="" width="1500" height="3249" draggable={false} />
              <img className="main-screen__layer main-screen__red-light" src={redLight} alt="" width="1500" height="3249" draggable={false} />
              <img className="main-screen__layer" src={lineArt} alt="" width="1500" height="3249" draggable={false} />
            </div>
          </div>
        </div>
      </div>
      <Outlet />
    </MenuCameraContext.Provider>
  );
}

export default function MainMenuLayout({ menuItems, onSelect: defaultSelect, footer, children, heading, status, canvasRef, guide, camera = homeCamera, className = "", label = "Main menu" }) {
  const navigate = useNavigate();
  const setCamera = useContext(MenuCameraContext);
  useLayoutEffect(() => { setCamera(camera); }, [camera, setCamera]);

  function selectItem(path, onSelect = defaultSelect) {
    onSelect?.();
    navigate(path);
  }

  return (
    <main className={`main-screen${footer ? " main-screen--with-footer" : ""}${heading ? " main-screen--game-menu" : ""} ${className}`} aria-label={label}>
      <div ref={canvasRef} className="main-screen__canvas">
        <nav className="main-screen__menu" aria-label="Main navigation">
          {heading && <h1 className="main-screen__heading">{heading}</h1>}
          {menuItems.map(({ label, path, guideTarget, disabled = false, onSelect }) => (
            <button className="main-screen__button" data-guide={guideTarget} key={path || label} type="button" disabled={disabled} onClick={() => selectItem(path, onSelect)}>
              {label}
            </button>
          ))}
          {status && <div className="main-screen__status">{status}</div>}
        </nav>
        {footer && <div className="main-screen__footer">{footer}</div>}
        {guide}
      </div>
      {children}
    </main>
  );
}
