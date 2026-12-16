import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Welcome from "./components/Welcome";
import Register from "./components/Register";
import AccountCreated from "./components/AccountCreated";
import Login from "./components/Login";
import PasswordRecovery from "./components/PasswordRecovery";
import { AuthProvider, RequireAuth } from "./auth/AuthContext";
import { GameSettingsProvider } from "./settings/GameSettingsContext";
import ResetPassword from "./components/ResetPassword";
import ResetConfirmation from "./components/ResetConfirmation";
import SecurityQuestions from "./components/SecurityQuestions";
import MainScreen from "./components/MainScreen";
import { MainMenuScene } from "./components/MainMenuLayout";
import GameMenu from "./components/GameMenu";
import Game from "./components/Game";
import { storyChapters } from "./content/story/chapters.js";
// import GameOld from "./components/GameOld";
import Settings from "./components/Settings";
import SaveLoad from "./components/SaveLoad";
import ChooseCharacter from "./components/ChooseCharacter";
import CharacterChat from "./components/CharacterChat";
import Inventory from "./components/Inventory";
import Collections from "./components/Collections";
import Plots from "./components/Plots";
import { SoundEffectsProvider } from "./components/SoundEffects";
import MainMenuMusic from "./components/MainMenuMusic";

function LegacyGameRedirect() {
  const location = useLocation();
  const pathname = /^\/game\/the-quiet-shore(?:\/|$)/.test(location.pathname)
    ? "/the-white-bench/1"
    : `${storyChapters[0].path}${location.pathname.slice("/game".length)}`;
  return <Navigate to={{ pathname, search: location.search, hash: location.hash }} state={location.state} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider><GameSettingsProvider><SoundEffectsProvider>
        <MainMenuMusic />
        <Routes>
          <Route element={<MainMenuScene />}>
            <Route path="/" element={<Welcome />} />
            <Route path="/starting" element={<MainScreen />} />
            <Route path="/play" element={<GameMenu />}>
              <Route path="inventory" element={<Inventory />} />
            </Route>
            <Route path="/play/chapters" element={<GameMenu chapterSelect />} />
          </Route>
          <Route path="/register" element={<Register />} />
          <Route path="/account-created" element={<AccountCreated />} />
          <Route path="/login" element={<Login />} />
          <Route path="/password-recovery" element={<PasswordRecovery />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/reset-confirmation" element={<ResetConfirmation />} />
          <Route element={<RequireAuth />}>
            <Route path="/security-questions" element={<SecurityQuestions />} />
          </Route>
          {storyChapters.map((story, index) => (
            <Route key={story.id} path={`${story.path}/:page?`} element={<Game story={story} nextStory={storyChapters[index + 1]} />}>
              <Route path="inventory" element={<Inventory />} />
              <Route path="settings" element={<Settings />} />
              <Route path="save-load" element={<SaveLoad mode="load" />} />
            </Route>
          ))}
          <Route path="/game/*" element={<LegacyGameRedirect />} />
          {/* Old game reader
          <Route path="/game-old" element={<GameOld />} />
          <Route path="/game-old/:page" element={<GameOld />} />
          <Route path="/game-old/:page/settings" element={<Settings gamePath="/game-old" />} />
          <Route path="/game-old/:page/save-load" element={<SaveLoad gamePath="/game-old" />} />
          */}
          <Route path="/chat" element={<ChooseCharacter />} />
          <Route path="/chat/:name" element={<CharacterChat />}>
            <Route path="inventory" element={<Inventory />} />
          </Route>
          <Route path="/inventory" element={<Navigate to={storyChapters[0].path} state={{ openInventory: true }} replace />} />
          <Route path="/collections" element={<Collections />} />
          <Route path="/plots/chapters/text" element={<Navigate to="/plots/chapters/ancient-gold-coin" replace />} />
          <Route path="/plots/:category?/:entryId?" element={<Plots />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SoundEffectsProvider></GameSettingsProvider></AuthProvider>
    </BrowserRouter>
  );
}

export default App;
