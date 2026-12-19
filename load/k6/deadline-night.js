// Mô phỏng đêm hạn nộp: sinh viên đăng nhập, xem danh sách bài, mở bài của mình, một phần nộp hoặc nộp lại.
// Chạy: docker compose --profile load run --rm k6 run /scripts/deadline-night.js
// Mặc định chỉ chặn lỗi đúng/sai. Đặt SLO=1 để chặn thêm mục tiêu độ trễ (mục tiêu, không phải kết quả).
import http from 'k6/http';
import { check } from 'k6';

// Địa chỉ api do compose truyền vào (API_URL), không đoán. Chạy k6 ngoài compose phải tự đặt -e API_URL=...
const API = __ENV.API_URL;
if (!API)
  throw new Error(
    'Thiếu API_URL. Chạy bằng: docker compose --profile load run --rm k6 run /scripts/deadline-night.js',
  );
const STUDENTS = Number(__ENV.STUDENTS || 6000);
const PEAK_RPS = Number(__ENV.PEAK_RPS || 200);
const SUBMIT_RATIO = Number(__ENV.SUBMIT_RATIO || 0.2);

const thresholds = {
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
  'http_req_duration{name:login}': ['max>=0'],
  'http_req_duration{name:list}': __ENV.SLO === '1' ? ['p(95)<300'] : ['max>=0'],
  'http_req_duration{name:mine}': __ENV.SLO === '1' ? ['p(95)<300'] : ['max>=0'],
  'http_req_duration{name:submit}': __ENV.SLO === '1' ? ['p(95)<800'] : ['max>=0'],
};

export const options = {
  scenarios: {
    deadline: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 200,
      maxVUs: 1500,
      stages: [
        { target: PEAK_RPS, duration: __ENV.RAMP || '1m' },
        { target: PEAK_RPS, duration: __ENV.HOLD || '3m' },
        { target: 0, duration: '30s' },
      ],
    },
  },
  thresholds,
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

const tokens = {};

function email(n) {
  return `sv${String(n).padStart(5, '0')}@bulk.test`;
}

function token(n) {
  if (!tokens[n]) {
    const res = http.post(`${API}/auth/dev-login`, JSON.stringify({ email: email(n) }), {
      headers: { 'content-type': 'application/json' },
      tags: { name: 'login' },
    });
    check(res, { 'login 200': (r) => r.status === 200 });
    tokens[n] = res.json('token');
  }
  return tokens[n];
}

export default function () {
  const n = 1 + Math.floor(Math.random() * STUDENTS);
  const auth = { authorization: `Bearer ${token(n)}` };

  const list = http.get(`${API}/me/assignments?limit=20`, {
    headers: auth,
    tags: { name: 'list' },
  });
  check(list, { 'list 200': (r) => r.status === 200 });
  const items = list.status === 200 ? list.json('items') : [];
  const individual = items.filter((a) => a.kind === 'INDIVIDUAL');
  if (individual.length === 0) return;
  const a = individual[Math.floor(Math.random() * individual.length)];

  const mine = http.get(`${API}/assignments/${a.id}/submissions/me`, {
    headers: auth,
    tags: { name: 'mine' },
    responseCallback: http.expectedStatuses(200, 404),
  });
  check(mine, { 'mine 200 or 404': (r) => r.status === 200 || r.status === 404 });

  if (Math.random() >= SUBMIT_RATIO) return;
  const headers = { ...auth, 'content-type': 'application/json' };
  if (mine.status === 200) headers['if-match'] = String(mine.json('version'));
  const text = `Bài làm của sinh viên ${n} cho ${a.code}, lần ${Date.now()}. `.repeat(20);
  const res = http.post(`${API}/assignments/${a.id}/submissions`, JSON.stringify({ text }), {
    headers,
    tags: { name: 'submit' },
    responseCallback: http.expectedStatuses(200, 201, 409),
  });
  // 409 là đúng khi hai lần nộp cùng lúc giành cùng version.
  check(res, { 'submit 200/201/409': (r) => [200, 201, 409].includes(r.status) });
}
