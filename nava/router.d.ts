import type { Component } from 'navajs';

/** Shows the pages in src/pages. */
export const Pages: Component;

/** The current address without the domain, such as "/about". */
export const path: { readonly value: string };

/** What comes after ? in the address: { page: "2" }. */
export const query: { readonly value: Readonly<Record<string, string>> };

/** True while the code of the next page is on its way. */
export const loading: { readonly value: boolean };

/** Opens a page: go("/about"), go("?page=2"), go(-1) for Back. */
export function go(to: string | number, options?: { replace?: boolean }): void;
