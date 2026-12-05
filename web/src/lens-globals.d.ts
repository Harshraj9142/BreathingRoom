// Lens Studio globals that the shared Lens modules mention but this site never calls
// (only getFigureMesh() in BreathingRoomFigureMesh.ts uses them, inside Lens Studio).
declare class MeshBuilder {
  constructor(layout: unknown);
  [key: string]: any;
}
type RenderMesh = unknown;
declare const MeshTopology: any;
declare const MeshIndexType: any;
declare function print(message: unknown): void;
