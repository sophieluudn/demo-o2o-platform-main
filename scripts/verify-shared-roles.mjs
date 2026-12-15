import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Execute the actual access functions with isolated data, without browser storage.
const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const access = source.slice(source.indexOf('const ALL_UNITS ='), source.indexOf('function deny()'));
const context = vm.createContext({});
vm.runInContext(`
  const systemData = {
    units: [{id: 1, name: 'A'}, {id: 2, name: 'B'}],
    roles: [
      {id: 1, unit: '*', permissions: ['roles']},
      {id: 2, unit: '*', permissions: ['project-list', 'members'], operationPermissions: ['members:export']},
      {id: 3, unit: 'B', permissions: ['project-list']},
    ],
    users: [{id: 2, enabled: true, assignments: [{unit: 'A', role: 2}]}],
  };
  const demoSession = {userId: 2, unitId: 1};
  const userAssignments = user => user.assignments || [];
  ${access}
  globalThis.check = expression => eval(expression);
`, context);
const check = context.check;
assert.equal(check('selectableUnits().map(u => u.name).join()'), 'A');
assert.equal(check('can("members", "export", "A")'), true);
assert.equal(check('can("members", "export-log", "A")'), true);
assert.equal(check('can("project-list", "view", "B")'), false);
assert.equal(check('isSystemAdmin()'), false);
check('demoSession.unitId = 2');
assert.equal(check('can("project-list")'), false);
check('systemData.users[0].assignments.push({unit: "B", role: 2})');
assert.equal(check('can("project-list")'), true);
assert.equal(check('selectableUnits().length'), 2);
check('systemData.roles[1].permissions = []');
assert.equal(check('can("project-list")'), false);
check('demoSession.unitId = 1');
assert.equal(check('can("project-list")'), false);
check('systemData.roles[1].enabled = false');
assert.equal(check('selectableUnits().length'), 0);
check('systemData.roles[1].enabled = true; systemData.users[0].assignments = [{unit: "*", role: 2}]');
assert.equal(check('validAssignments().length'), 0);
check('systemData.users[0].assignments = [{unit: "A", role: 3}]');
assert.equal(check('validAssignments().length'), 0);
console.log('PASS: shared role assignments, export permissions, unit isolation, shared updates, disabled roles and invalid assignments');
