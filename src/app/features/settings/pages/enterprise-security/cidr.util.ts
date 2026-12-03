const IPV4_PART = /^(0|[1-9]\d{0,2})$/;
const IPV6_GROUP = /^[0-9a-fA-F]{1,4}$/;

function isIpv4(text: string): boolean {
  const parts = text.split('.');
  return parts.length === 4 && parts.every((part) => IPV4_PART.test(part) && Number(part) <= 255);
}

function isIpv6(text: string): boolean {
  if (text === '' || text.includes(':::') || (text.match(/::/g) ?? []).length > 1) {
    return false;
  }

  let groups = text;
  let ipv4Tail = 0;
  const lastColon = text.lastIndexOf(':');

  // An embedded IPv4 tail (::ffff:203.0.113.5) counts for two groups.
  if (text.includes('.')) {
    if (!isIpv4(text.slice(lastColon + 1))) {
      return false;
    }
    ipv4Tail = 2;
    groups = text.slice(0, lastColon + 1) + '0';
  }

  const compressed = groups.includes('::');
  const [head = '', tail = ''] = compressed ? groups.split('::') : [groups, ''];
  const parts = [...head.split(':'), ...tail.split(':')].filter((part) => part !== '');

  if (!parts.every((part) => IPV6_GROUP.test(part))) {
    return false;
  }

  const count = parts.length + (ipv4Tail > 0 ? ipv4Tail - 1 : 0);

  return compressed ? count < 8 : count === 8 && !groups.startsWith(':') && !groups.endsWith(':');
}

/**
 * Whether the text is an IPv4 or IPv6 address, or an address with a prefix length in range (/0-/32, /0-/128). A bare
 * address is a single host. Mirrors the server rule, which stays the authority.
 */
export function isValidCidr(value: string): boolean {
  const text = value.trim();
  if (text === '') {
    return false;
  }

  const parts = text.split('/');
  if (parts.length > 2) {
    return false;
  }

  const [address = '', prefix] = parts;
  const v4 = isIpv4(address);
  const v6 = !v4 && address.includes(':') && isIpv6(address);

  if (!v4 && !v6) {
    return false;
  }

  if (prefix === undefined) {
    return true;
  }

  return /^\d{1,3}$/.test(prefix) && Number(prefix) <= (v4 ? 32 : 128);
}

/** The entries that are not a valid address or network, to list them in the error text. */
export function invalidCidrs(values: readonly string[]): string[] {
  return values.filter((value) => !isValidCidr(value));
}
