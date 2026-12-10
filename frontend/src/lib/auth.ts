type AccessTokenProvider = () => string | null | Promise<string | null>

let provider: AccessTokenProvider = () => null

export function setAccessTokenProvider(next: AccessTokenProvider): void {
  provider = next
}

export async function getAccessToken(): Promise<string | null> {
  return provider()
}
