const buckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];
const requests = 'buscagames_http_requests_total';
const duration = 'buscagames_http_request_duration_seconds';

export function httpMetrics() {
  const statuses = { '1xx': 0, '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
  const counts = buckets.map(() => 0);
  let total = 0;
  let sum = 0;

  return {
    observe(res) {
      const start = process.hrtime.bigint();
      res.once('finish', () => {
        const seconds = Number(process.hrtime.bigint() - start) / 1e9;
        statuses[`${Math.floor(res.statusCode / 100)}xx`]++;
        total++;
        sum += seconds;
        for (const [index, bound] of buckets.entries()) {
          if (seconds <= bound) counts[index]++;
        }
      });
    },
    render() {
      return [
        `# HELP ${requests} Completed HTTP requests by status class.`,
        `# TYPE ${requests} counter`,
        ...Object.entries(statuses).map(([status, count]) => `${requests}{status_class="${status}"} ${count}`),
        `# HELP ${duration} Time to write completed HTTP responses in seconds.`,
        `# TYPE ${duration} histogram`,
        ...buckets.map((bound, index) => `${duration}_bucket{le="${bound}"} ${counts[index]}`),
        `${duration}_bucket{le="+Inf"} ${total}`,
        `${duration}_sum ${sum}`,
        `${duration}_count ${total}`,
        '',
      ].join('\n');
    },
  };
}
