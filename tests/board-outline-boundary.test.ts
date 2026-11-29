import { expect, test } from "bun:test"
import { cju } from "@tscircuit/circuit-json-util"
import type { CircuitJson } from "circuit-json"
import { compose, scale, translate } from "transformation-matrix"
import { AddStructureStage } from "../lib/stages/AddStructureStage"
import { InitializeDsnStage } from "../lib/stages/InitializeDsnStage"
import type { ConverterContext } from "../lib/types"

test("exports custom pcb_board.outline polygon and translation-invariant via diameters", () => {
  const circuitJson: CircuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_l",
      width: 40,
      height: 30,
      center: { x: 10, y: 10 },
      thickness: 1.6,
      num_layers: 2,
      material: "fr4" as const,
      outline: [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
        { x: 30, y: 10 },
        { x: 10, y: 10 },
        { x: 10, y: 20 },
        { x: 0, y: 20 },
      ],
    },
    {
      type: "pcb_via",
      pcb_via_id: "pcb_via_1",
      x: 5,
      y: 5,
      outer_diameter: 0.8,
      hole_diameter: 0.4,
      layers: ["top", "bottom"],
    },
  ]

  const ctx: ConverterContext = {
    circuitJson,
    db: cju(circuitJson),
    circuitJsonToDsnTransformMatrix: compose(scale(1000), translate(-10, -10)),
  }

  new InitializeDsnStage(circuitJson, ctx).runUntilFinished()
  const stage = new AddStructureStage(circuitJson, ctx)
  stage.runUntilFinished()

  const output = stage.getOutput()
  const coords = output.structure?.boundary?.paths?.[0]?.coordinates
  expect(coords).toEqual([
    -10000, -10000, 20000, -10000, 20000, 0, 0, 0, 0, 10000, -10000, 10000,
    -10000, -10000,
  ])
  expect(ctx.viaPadstackName).toBe("Via[0-1]_800:400_um")
})
