"""从项目根目录执行 python3 -B -m unittest discover -s tests -p test_planner.py -v"""
from collections import Counter
from copy import deepcopy
from itertools import product
import random
import unittest

from planner import plan, seed


class PlannerTests(unittest.TestCase):
    def check_schedule(self, staff, result, locked=None):
        self.assertEqual(set(result), set(range(70)))
        people = {p["id"]: p for p in staff}
        days = set()
        loads = Counter()
        for job, pid in result.items():
            if locked and job in locked:
                self.assertEqual(pid, locked[job])
            if pid is None:
                continue
            self.assertIn(job // 2, people[pid]["available"])
            pair = pid, job // 10
            self.assertNotIn(pair, days)
            days.add(pair)
            loads[pid] += 1
            self.assertLessEqual(loads[pid], people[pid]["limit"])
        return loads

    def test_default_week(self):
        staff = seed()
        self.assertEqual(len(staff), 20)
        self.assertEqual([p["id"] for p in staff], list(range(1, 21)))
        self.assertEqual(len({p["name"] for p in staff}), 20)
        for person in staff:
            self.assertIn(person["limit"], range(4, 7))
            self.assertTrue(set(person["available"]) <= set(range(35)))
        result = plan(staff)
        loads = self.check_schedule(staff, result)
        self.assertNotIn(None, result.values())
        self.assertEqual(result[0], 1)
        self.assertEqual(staff[0]["name"], "林晓")
        self.assertEqual(sorted(loads.values()), [3] * 10 + [4] * 10)

    def test_deterministic_no_mutation(self):
        staff = seed()
        before = deepcopy(staff)
        self.assertEqual(plan(staff), plan(staff[::-1]))
        self.assertEqual(staff, before)

    def test_changes_and_no_availability(self):
        staff = seed()
        staff[0]["available"].remove(0)
        result = plan(staff)
        self.check_schedule(staff, result)
        self.assertNotEqual(result[0], 1)
        self.assertNotIn(None, result.values())
        for person in staff:
            person["available"] = []
        self.assertEqual(plan(staff), dict.fromkeys(range(70)))
        self.assertEqual(plan([]), dict.fromkeys(range(70)))

    def test_reroute_to_prevent_avoidable_vacancy(self):
        # 如果先让员工 1 占用第一段，员工 3 会无班可接，第二段无人补位。
        staff = [dict(id=i, limit=1, available=slots)
                 for i, slots in enumerate(([0, 1], [0], [0], [1]), 1)]
        result = plan(staff)
        self.check_schedule(staff, result)
        self.assertEqual({result[0], result[1]}, {2, 3})
        self.assertEqual({result[2], result[3]}, {1, 4})
        self.assertEqual(list(result.values()).count(None), 66)

    def test_locked_people_and_vacancies(self):
        fixed = {0: 2, 1: None, 10: 1, 20: 1}
        staff = seed()
        staff[0]["limit"] = 2
        result = plan(staff, fixed)
        loads = self.check_schedule(staff, result, fixed)
        self.assertEqual(loads[1], 2)
        self.assertEqual(list(result.values()).count(None), 1)
        self.assertEqual(plan(staff, result), result)

    def test_invalid_locks(self):
        staff = seed()
        for lock in ({70: None}, {0: 1, 2: 1}, {0: 7}, {0: 21},
                     {0: 1, 10: 1, 20: 1, 30: 1, 40: 1}):
            with self.subTest(lock=lock), self.assertRaises(ValueError):
                plan(staff, lock)

    def test_weekly_load_includes_locked_shifts(self):
        staff = [dict(id=i, limit=3, available=[0, 5, 10]) for i in range(1, 4)]
        fixed = {0: 1, 10: 1, 1: None, 11: None}
        result = plan(staff, fixed)
        self.check_schedule(staff, result, fixed)
        self.assertEqual({result[20], result[21]}, {2, 3})

    def test_stable_when_nothing_changes(self):
        staff = seed()
        original = plan(staff)
        swapped = {j: original[j ^ 1] for j in original}
        self.assertEqual(plan(staff, previous=swapped), swapped)

    def test_small_availability_edit(self):
        staff = seed()
        old = plan(staff)
        staff[0]["available"].remove(0)
        result = plan(staff, previous=old)
        loads = self.check_schedule(staff, result)
        self.assertEqual(sorted(loads.values()), [3] * 10 + [4] * 10)
        self.assertEqual(sum(result[j] != old[j] for j in old), 2)
        self.assertEqual(result[1], old[1])
        self.assertNotEqual(result[0], old[0])

    def test_keep_old_window_if_original_role_locked(self):
        staff = [dict(id=i, limit=1, available=[0]) for i in (1, 2)]
        self.assertEqual(plan(staff, {0: None}, {0: 2})[1], 2)
        self.assertEqual(plan(staff, {0: None}, {0: 1, 1: 2})[1], 2)
        # 员工 2 的原岗 0 必须保留，新调入的员工 1 补 1 号岗。
        self.assertEqual(plan(staff, previous={0: 2})[0], 2)

    def test_higher_priorities_take_precedence(self):
        staff = [dict(id=1, limit=1, available=[0, 1]),
                 dict(id=2, limit=1, available=[0])]
        result = plan(staff, {1: None}, {0: 1})
        self.assertEqual(result[0], 2)
        self.assertIn(1, (result[2], result[3]))
        staff = [dict(id=i, limit=2, available=[0, 5]) for i in (1, 2)]
        result = plan(staff, {1: None, 11: None}, {0: 1, 10: 1})
        self.assertEqual({result[0], result[10]}, {1, 2})

    def test_random_instances_against_exhaustive_search(self):
        # 在 3 人、2 日、3 时段的小实例上枚举所有合法排法，比较两级目标。
        rng = random.Random(34)
        jobs = (0, 1, 2, 3, 10, 11)
        for _ in range(32):
            staff = [dict(id=i, limit=rng.randint(1, 2),
                          available=[w for w in (0, 1, 5) if rng.random() < .65])
                     for i in range(1, 4)]
            choices = [[None] + [p["id"] for p in staff if j // 2 in p["available"]]
                       for j in jobs]
            previous = dict(zip(jobs[:4], rng.sample([None, 1, 2, 3], 4)))
            previous.update(zip(jobs[4:], rng.sample([None, 1, 2, 3], 2)))
            old_windows = {(j // 2, pid) for j, pid in previous.items() if pid}
            lock = {rng.choice(jobs): None} if rng.choice([True, False]) else {}
            best = (0, 0)
            best_stable = (0, 0, 0, 0)

            def stability(pairs):
                filled = [(j, pid) for j, pid in pairs if pid]
                return (-sum((j // 2, pid) in old_windows for j, pid in filled),
                        -sum(previous[j] == pid for j, pid in filled))

            for ids in product(*choices):
                days = [(pid, j // 10) for pid, j in zip(ids, jobs) if pid]
                if len(days) != len(set(days)):
                    continue
                loads = [ids.count(p["id"]) for p in staff]
                if any(n > p["limit"] for n, p in zip(loads, staff)):
                    continue
                objective = (-sum(loads), sum(n * n for n in loads))
                best = min(best, objective)
                if not any(j in lock and pid for j, pid in zip(jobs, ids)):
                    best_stable = min(best_stable, objective + stability(zip(jobs, ids)))
            actual = self.check_schedule(staff, plan(staff))
            self.assertEqual((-sum(actual.values()), sum(n*n for n in actual.values())),
                             best, staff)
            result = plan(staff, lock, previous)
            actual = self.check_schedule(staff, result, lock)
            objective = (-sum(actual.values()), sum(n*n for n in actual.values()))
            self.assertEqual(objective + stability(result.items()), best_stable,
                             (staff, lock, previous))


if __name__ == "__main__":
    unittest.main()
