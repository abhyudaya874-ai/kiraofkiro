"use client";
import { createContext, useContext } from "react";
import type { Level } from "@/lib/computer/models";
import { effortOf, type EffortTheme } from "./effort";

const Ctx = createContext<Level>("standard");

/** Tells every orb below it which effort level the person chose for this conversation. */
export const EffortProvider = Ctx.Provider;

/** The level in force: the one an orb was handed, else the conversation's. It decides which character leads. */
export function useEffortLevel(level?: Level): Level {
  const fromConversation = useContext(Ctx);
  return level ?? fromConversation;
}

/** The theme in force: the `level` an orb was handed (a form that has its own slider), else the conversation's. */
export function useEffort(level?: Level): EffortTheme {
  const fromConversation = useContext(Ctx);
  return effortOf(level ?? fromConversation);
}
