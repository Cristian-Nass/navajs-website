/** A compiled Nava component. */
export type Component = (props: any, children?: () => Node[]) => Node[];

/** Shows a component inside an element. Returns a function that removes it again. */
export function mount(component: Component, target: Element): () => void;
