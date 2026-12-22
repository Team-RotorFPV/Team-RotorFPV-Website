import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventName, getResult } from './results.js';

test('getResult reads podium places and awards out of the achievement text', () => {
  const cases = [
    ['Secured the championship title at the Indian Space Drone Challenge.', 'Champions'],
    ['Claimed 2nd Runner-Up at Cognizance, IIT Roorkee.', '2nd runner-up'],
    ['Won 1st place at the International Space Drone Challenge.', '1st place'],
    ['Achieved overall 2nd position at Cognizance.', '2nd place'],
    ['Placed 3rd in the IDRL SAH Series Season 3.', '3rd place'],
    ['Finished 22nd overall at Aerothon 2024 while taking home 1st place in the Innovation category.', '1st in Innovation'],
    ['Ranked 7th overall, and claimed 1st place in the Beginners Race category.', '1st in Beginners'],
    ['Won the Best Dropping Mechanism award at the Dhanvantari Competition.', 'Award'],
  ];
  for (const [description, expected] of cases) assert.equal(getResult({ description }), expected);
});

test('getResult stays silent about anything that is not a podium finish', () => {
  assert.equal(getResult({ description: 'Finished 7th overall at the SAE ADDC 2025.' }), null);
  assert.equal(getResult({ description: 'Finished 22nd overall at Aerothon 2024.' }), null);
  assert.equal(getResult({ description: 'Conducted a hands-on Drone Modelling Workshop.' }), null);
  assert.equal(getResult({}), null);
});

test('getResult prefers the result typed in the admin', () => {
  assert.equal(getResult({ description: 'Placed 3rd in the league.', result: ' Best rookie ' }), 'Best rookie');
  assert.equal(getResult({ description: 'Placed 3rd in the league.', result: '  ' }), '3rd place');
});

test('getEventName drops the placing, the year and "Award"', () => {
  assert.equal(getEventName({ title: '1st Place – LOS Race', year: '2019' }), 'LOS Race');
  assert.equal(getEventName({ title: 'ISDC 2026', year: '2026' }), 'ISDC');
  assert.equal(getEventName({ title: 'Best Dropping Mechanism Award', year: '2020' }), 'Best Dropping Mechanism');
  assert.equal(getEventName({ title: "Cognizance '23, IIT Roorkee", year: '2023' }), "Cognizance '23, IIT Roorkee");
});
