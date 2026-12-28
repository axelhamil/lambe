export interface Arrangement {
  parent: Node;
  nodes: Node[];
  extras: ReadonlySet<Node>;
}

export interface Layout {
  arrangements: Arrangement[];
  data: Map<Text, string>;
  dropped: Node[];
}
