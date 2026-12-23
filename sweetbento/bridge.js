// The app asks window.claude.use("db") for its storage. cloud.js answers once an allowed person has signed in.
{
  let open;
  const db = new Promise(r => { open = r; });
  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  };
  window.claude = { use: async name => name === 'db' ? db : name === 'downloads' ? downloads : null };
  window.openBooks = open;
}
