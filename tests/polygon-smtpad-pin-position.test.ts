import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { CircuitJsonToDsnConverter } from "../lib/CircuitJsonToDsnConverter"

/**
 * Builds a two pad chip centered at (cx, 2): pin1 is a polygon pad (a square
 * of side `polygonSize` centered 1.5mm left of the chip center), pin2 is a
 * 1mm rect pad 0.5mm right of the chip center. Polygon pads in circuit json
 * only have absolute `points`, no `x`/`y`, which is what tscircuit emits for
 * <smtpad shape="polygon" />.
 */
const makeChip = (
  index: number,
  cx: number,
  polygonSize: number,
): AnyCircuitElement[] => {
  const half = polygonSize / 2
  const px = cx - 1.5
  return [
    {
      type: "source_component",
      source_component_id: `source_component_${index}`,
      ftype: "simple_chip",
      name: `U${index + 1}`,
    },
    ...[1, 2].map(
      (pin) =>
        ({
          type: "source_port",
          source_port_id: `source_port_${index}_${pin}`,
          source_component_id: `source_component_${index}`,
          name: `pin${pin}`,
          pin_number: pin,
          port_hints: [`pin${pin}`, `${pin}`],
        }) as AnyCircuitElement,
    ),
    {
      type: "pcb_component",
      pcb_component_id: `pcb_component_${index}`,
      source_component_id: `source_component_${index}`,
      center: { x: cx, y: 2 },
      width: 2,
      height: 1,
      layer: "top",
      rotation: 0,
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_port",
      pcb_port_id: `pcb_port_${index}_1`,
      source_port_id: `source_port_${index}_1`,
      pcb_component_id: `pcb_component_${index}`,
      x: px,
      y: 2,
      layers: ["top"],
    },
    {
      type: "pcb_port",
      pcb_port_id: `pcb_port_${index}_2`,
      source_port_id: `source_port_${index}_2`,
      pcb_component_id: `pcb_component_${index}`,
      x: cx + 0.5,
      y: 2,
      layers: ["top"],
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: `pcb_smtpad_${index}_1`,
      pcb_component_id: `pcb_component_${index}`,
      pcb_port_id: `pcb_port_${index}_1`,
      layer: "top",
      shape: "polygon",
      points: [
        { x: px - half, y: 2 - half },
        { x: px + half, y: 2 - half },
        { x: px + half, y: 2 + half },
        { x: px - half, y: 2 + half },
      ],
      port_hints: ["pin1"],
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: `pcb_smtpad_${index}_2`,
      pcb_component_id: `pcb_component_${index}`,
      pcb_port_id: `pcb_port_${index}_2`,
      layer: "top",
      shape: "rect",
      x: cx + 0.5,
      y: 2,
      width: 1,
      height: 1,
      port_hints: ["pin2"],
    },
  ] as AnyCircuitElement[]
}

test("polygon smt pads get a real pin position and a pin-local padstack", () => {
  const circuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_0",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.4,
      num_layers: 2,
      material: "fr4",
    },
    // U1 has a 1mm polygon pad, U2 has a 0.6mm polygon pad
    ...makeChip(0, 3.5, 1),
    ...makeChip(1, -3.5, 0.6),
  ] as AnyCircuitElement[]

  const converter = new CircuitJsonToDsnConverter(circuitJson)
  converter.runUntilFinished()
  const dsn = converter.getOutputString()

  expect(dsn).not.toContain("NaN")

  // The two chips have different polygon pads, so they must not share an image
  expect(dsn).toContain("(place pcb_component_0 3500 2000 front 0 )")
  expect(dsn).toContain("(place pcb_component_1 -3500 2000 front 0 )")
  const images = dsn.match(/\(image\n\s+(\S+)/g) ?? []
  expect(images).toHaveLength(2)

  const library = dsn.slice(dsn.indexOf("(library"), dsn.indexOf("(network"))
  expect(library).toMatchInlineSnapshot(`
    "(library
        (image
          footprint_2000x1000_0
          (pin po9bbnl 1 -1500 0 0)
          (pin p1000x1000 2 500 0 0)
        )
        (image
          footprint_2000x1000_1
          (pin pfm2h4x 1 -1500 0 0)
          (pin p1000x1000 2 500 0 0)
        )
        (padstack
          po9bbnl
          (shape
            (polygon F.Cu 0 -500 -500 500 -500 500 500 -500 500 )
          )
        )
        (padstack
          p1000x1000
          (shape
            (rect F.Cu -500 -500 500 500 )
          )
        )
        (padstack
          pfm2h4x
          (shape
            (polygon F.Cu 0 -300 -300 300 -300 300 300 -300 300 )
          )
        )
        (padstack
          Via[0-1]_600:300_um
          (shape
            (circle F.Cu 600 )
          )
          (shape
            (circle B.Cu 600 )
          )
          (attach off)
        )
      )
      "
  `)
})
