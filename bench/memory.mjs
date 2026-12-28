// Preloaded only in the measured CLI process. Git children are excluded.
process.on('exit', () => console.error(process.resourceUsage().maxRSS))
