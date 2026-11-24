const response = await fetch("http://127.0.0.1:3001/api/v1/health");
process.exit(response.ok ? 0 : 1);
