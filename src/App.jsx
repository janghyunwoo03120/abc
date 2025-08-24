// src/App.jsx
import React from "react";
import Game from "./Game";

export default function App() {
  return (
    <div
      style={{
        margin: 0,
        padding: 0,
        width: "100vw",
        height: "100vh",
        background: "#000", // 전체 배경 검은색
        overflow: "hidden",
      }}
    >
      <Game />
    </div>
  );
}


