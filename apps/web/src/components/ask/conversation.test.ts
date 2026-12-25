import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversation } from "./conversation";

const fetched = vi.fn();
const reply = (body: unknown, ok = true) => fetched.mockResolvedValueOnce({ ok, json: async () => body });
const S = () => useConversation.getState();
const flush = () => new Promise((r) => setTimeout(r, 5));
const sent = (n: number) => JSON.parse(fetched.mock.calls[n][1].body);
beforeEach(() => {
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
  useConversation.setState({ user: null, turns: [] });
});

describe("Ask Wonder's conversation", () => {
  it("sends a follow-up with the AI answers before it, never one from their own data", async () => {
    reply({ answer: "Qubits.", source: "model" });
    S().ask("u", "what is a qubit", { decision: "run" });
    await flush();
    S().ask("u", "What should I focus on today?", { own: { type: "today_priorities", subject: "" }, decision: "run" });
    reply({ answer: "Because.", source: "model" });
    S().ask("u", "why does it matter", { decision: "run" });
    await flush();
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(sent(0)).toEqual({ question: "what is a qubit" });
    expect(sent(1)).toEqual({ question: "why does it matter", before: [{ q: "what is a qubit", a: "Qubits." }] });
    expect(S().turns.map((t) => t.state)).toEqual(["done", "own", "done"]);
  });
  it("asks once for the same question sent twice, and waits for a press on Ask me", async () => {
    reply({ answer: "A.", source: "model" });
    S().ask("u", "what is a qubit", { decision: "run" });
    S().ask("u", "what is a qubit", { decision: "run" });
    await flush();
    S().ask("u", "what is a photon", { decision: "ask" });
    S().ask("u", "what is an ion", { decision: "skip" });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(S().turns.map((t) => t.state)).toEqual(["done", "held", "off"]);
    reply({ answer: "B.", source: "model" });
    S().answer(S().turns[1].id);
    await flush();
    expect(S().turns[1]).toMatchObject({ state: "done", reply: { answer: "B." } });
  });
  it("keeps a failure to try again, and starts empty for another account", async () => {
    reply({ error: "Too many questions in a row." }, false);
    S().ask("u", "what is a qubit", { decision: "run" });
    await flush();
    expect(S().turns[0]).toMatchObject({ state: "failed", error: "Too many questions in a row." });
    S().ask("other", "what is an ion", { decision: "skip" });
    expect(S().turns.map((t) => t.q)).toEqual(["what is an ion"]);
  });
});
