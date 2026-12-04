/**
 * CAIP-2 / CAIP-10 / CAIP-19 helpers.
 *
 * ENS payment and account records are specified in CAIP form, so the ENS layer
 * writes these strings and the settlement layer parses them back. Keeping the
 * grammar in one file stops a malformed record from being written and only
 * discovered when a judge resolves the name.
 */

export type Caip2 = `eip155:${number}`;
export type Caip10 = `eip155:${number}:0x${string}`;
export type Caip19Erc20 = `eip155:${number}/erc20:0x${string}`;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function assertAddress(value: string): asserts value is `0x${string}` {
  if (!ADDRESS.test(value)) throw new Error(`Not a 20-byte hex address: ${value}`);
}

export const caip2 = (chainId: number): Caip2 => `eip155:${chainId}`;

export function caip10(chainId: number, address: string): Caip10 {
  assertAddress(address);
  return `eip155:${chainId}:${address.toLowerCase() as `0x${string}`}`;
}

export function caip19Erc20(chainId: number, token: string): Caip19Erc20 {
  assertAddress(token);
  return `eip155:${chainId}/erc20:${token.toLowerCase() as `0x${string}`}`;
}

export interface ParsedAccount {
  chainId: number;
  address: `0x${string}`;
}

export function parseCaip10(value: string): ParsedAccount {
  const match = /^eip155:(\d+):(0x[0-9a-fA-F]{40})$/.exec(value.trim());
  if (!match) throw new Error(`Malformed CAIP-10 account: ${value}`);
  return { chainId: Number(match[1]), address: match[2]!.toLowerCase() as `0x${string}` };
}

export function parseCaip19Erc20(value: string): ParsedAccount {
  const match = /^eip155:(\d+)\/erc20:(0x[0-9a-fA-F]{40})$/.exec(value.trim());
  if (!match) throw new Error(`Malformed CAIP-19 asset: ${value}`);
  return { chainId: Number(match[1]), address: match[2]!.toLowerCase() as `0x${string}` };
}

/** Hedera native ids (0.0.x) are not CAIP, so they get their own guard. */
export function assertHederaId(value: string): asserts value is `${number}.${number}.${number}` {
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error(`Not a Hedera entity id: ${value}`);
}

/** "hcs://296/0.0.123456" - how a verdict topic is published in an ENS record. */
export function hcsUri(chainId: number, topicId: string): string {
  assertHederaId(topicId);
  return `hcs://${chainId}/${topicId}`;
}

export function parseHcsUri(value: string): { chainId: number; topicId: string } {
  const match = /^hcs:\/\/(\d+)\/(\d+\.\d+\.\d+)$/.exec(value.trim());
  if (!match) throw new Error(`Malformed HCS URI: ${value}`);
  return { chainId: Number(match[1]), topicId: match[2]! };
}
