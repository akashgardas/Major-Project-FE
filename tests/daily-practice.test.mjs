import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarCoverage, calendarStatus, recentScores, filterChallenges, suggestedTopics } from '../src/components/dailyQuiz/practiceData.ts';
const challenge = { id: 'one', topic: 'Algebra', starts_on: '2026-12-01', ends_on: '2026-12-12', duration_days: 7, status: 'active', closed_on: null, scheduled_intervals: [{ starts_on: '2026-12-01', ends_on: '2026-12-03' }, { starts_on: '2026-12-09', ends_on: '2026-12-12' }] };
test('calendar preserves missed, upcoming, completed and late-extension gap states', () => {
  const today = '2026-12-10';
  assert.equal(calendarStatus(challenge, '2026-12-01', today, { status: 'submitted' }), 'Completed');
  assert.equal(calendarStatus(challenge, '2026-12-02', today), 'Missed');
  assert.equal(calendarStatus(challenge, '2026-12-05', today), 'Outside schedule');
  assert.equal(calendarStatus(challenge, today, today), 'Today');
  assert.equal(calendarStatus(challenge, '2026-12-11', today), 'Upcoming');
  assert.deepEqual(calendarCoverage(challenge), { hasUnknownHistory: false, spansGap: true });
});
test('legacy unknown dates and cancellation are not missed progress', () => {
  const legacy = { ...challenge, scheduled_intervals: [challenge.scheduled_intervals[1]] };
  assert.equal(calendarStatus(legacy, '2026-12-01', '2026-12-10'), 'No record');
  assert.equal(calendarStatus({ ...challenge, status:'cancelled', closed_on:'2026-12-09' }, '2026-12-10', '2026-12-10'), 'No record');
  assert.equal(calendarStatus(challenge, '2026-12-10', '2026-12-10', { status:'missed' }), 'Missed');
});
test('scores include actual zero scores and exclude pending and missing accuracy', () => {
  const records = [{ status:'submitted', accuracy:0, quiz_date:'2026-12-02' }, { status:'pending', accuracy:null }, { status:'submitted', accuracy:null }, { status:'submitted', accuracy:80, quiz_date:'2026-12-01' }];
  assert.deepEqual(recentScores(records).map(record => record.accuracy), [80,0]);
  assert.deepEqual(recentScores([]), []);
});
test('history search and status filter include only matching records', () => {
  const history = [challenge, { ...challenge, id:'two', topic:'Algebra II', status:'completed' }];
  assert.deepEqual(filterChallenges(history,' ALGEBRA ','completed').map(item => item.id), ['two']);
  assert.deepEqual(filterChallenges([], '', 'all'), []);
});
test('suggestions deduplicate actual topics and remove unsupported lengths', () => {
  assert.deepEqual(suggestedTopics([' Algebra ', ''], ['algebra', 'x'.repeat(301), 'Calculus']), ['Algebra','Calculus']);
});
