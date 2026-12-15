// The UI fixture never connects to Supabase.
export const supabase = {
  async rpc() { return { data: [], error: null } },
  from() {
    return {
      select() { return { eq() { return { async order() { return { data: [], error: null } } } } } },
    }
  },
}
