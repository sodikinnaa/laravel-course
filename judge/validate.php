<?php
/**
 * Validates every lesson against the real judge.
 *
 *   php judge/validate.php [lesson-id ...] [--docker]
 *
 * For each lesson (course.json order, or only the ids given):
 *   - required files exist and test names follow test_sample_<n> / test_hidden_<n>
 *   - solution.php is accepted on submit and on run
 *   - starter.php is NOT accepted on submit
 *   - no hidden case carries a message (hidden tests must never leak)
 * Prints one line per lesson and exits 1 if anything fails.
 */

declare(strict_types=1);

$root = dirname(__DIR__);
$args = array_slice($argv, 1);
$docker = in_array('--docker', $args, true);
$only = array_values(array_filter($args, fn (string $a) => !str_starts_with($a, '--')));

$course = json_decode((string) file_get_contents("$root/content/course.json"), true);
if (!is_array($course) || !isset($course['modules'])) {
    fwrite(STDERR, "content/course.json is missing or invalid\n");
    exit(1);
}
$ids = [];
foreach ($course['modules'] as $module) {
    foreach ($module['lessons'] as $id) {
        $ids[] = $id;
    }
}
foreach ($only as $id) {
    if (!in_array($id, $ids, true)) {
        fwrite(STDERR, "unknown lesson: $id\n");
        exit(1);
    }
}
if ($only) {
    $ids = $only;
}

$failed = 0;
foreach ($ids as $id) {
    $dir = "$root/content/lessons/$id";
    $problems = check_files($dir);
    if (!$problems) {
        $problems = array_merge(
            expect($dir, 'solution.php', 'submit', true),
            expect($dir, 'solution.php', 'run', true),
            expect($dir, 'starter.php', 'submit', false),
        );
    }
    if ($problems) {
        $failed++;
        echo "FAIL $id: " . implode('; ', $problems) . "\n";
    } else {
        echo " ok  $id\n";
    }
}
echo $failed ? "\n$failed of " . count($ids) . " lesson(s) failed\n" : "\nall " . count($ids) . " lessons ok\n";
exit($failed ? 1 : 0);

// ---------------------------------------------------------------------------------------------

function check_files(string $dir): array
{
    $problems = [];
    foreach (['lesson.md', 'starter.php', 'solution.php', 'samples.php', 'hidden.php'] as $f) {
        if (!is_file("$dir/$f")) {
            $problems[] = "missing $f";
        }
    }
    if ($problems) {
        return $problems;
    }

    $md = (string) file_get_contents("$dir/lesson.md");
    if (!preg_match('/^---\n(.*?)\n---/s', $md, $m)) {
        return ['lesson.md has no front matter'];
    }
    foreach (['title', 'summary', 'difficulty', 'file', 'database', 'hints'] as $key) {
        if (!preg_match('/^' . $key . ':/m', $m[1])) {
            $problems[] = "lesson.md front matter has no '$key'";
        }
    }
    if (preg_match('/^difficulty:\s*(\S+)/m', $m[1], $d) && !in_array($d[1], ['easy', 'medium', 'hard'], true)) {
        $problems[] = 'difficulty must be easy, medium or hard';
    }

    foreach (['samples' => 'sample', 'hidden' => 'hidden'] as $file => $kind) {
        $src = (string) file_get_contents("$dir/$file.php");
        if (!str_starts_with(ltrim($src), '<?php')) {
            $problems[] = "$file.php must start with <?php";
        }
        preg_match_all('/public\s+function\s+(test\w*)\s*\(/', $src, $all);
        $bad = array_filter($all[1], fn (string $n) => !preg_match("/^test_{$kind}_\\d+$/", $n));
        if ($bad) {
            $problems[] = "$file.php: bad test name(s) " . implode(', ', $bad) . " (use test_{$kind}_<n>)";
        }
        $min = $kind === 'sample' ? 2 : 4;
        if (count($all[1]) < $min) {
            $problems[] = "$file.php needs at least $min tests";
        }
        if (count($all[1]) !== count(array_unique($all[1]))) {
            $problems[] = "$file.php has duplicate test names";
        }
    }
    return $problems;
}

function expect(string $dir, string $code, string $mode, bool $accepted): array
{
    global $docker;
    $out = tempnam(sys_get_temp_dir(), 'dojo-validate-');
    $cmd = [PHP_BINARY, __DIR__ . '/judge.php', "--lesson=$dir", "--code=$dir/$code", "--mode=$mode", "--out=$out"];
    if ($docker) {
        $cmd[] = '--docker';
    }
    $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $exit = proc_close($proc);
    $result = json_decode((string) @file_get_contents($out), true);
    @unlink($out);

    $what = "$code $mode";
    if ($exit !== 0 || !is_array($result)) {
        return ["$what: judge crashed (exit $exit) " . trim($stderr . ' ' . $stdout)];
    }
    $problems = [];
    foreach ($result['cases'] ?? [] as $case) {
        if (($case['kind'] ?? '') === 'hidden' && isset($case['message'])) {
            $problems[] = "$what: hidden case '{$case['label']}' has a message";
        }
    }
    $verdict = $result['verdict'] ?? '?';
    if ($accepted && $verdict !== 'accepted') {
        $failing = array_map(
            fn (array $c) => $c['label'] . (isset($c['message']) ? ' (' . strtok($c['message'], "\n") . ' ' . trim((string) strtok("\n")) . ')' : ''),
            array_filter($result['cases'] ?? [], fn (array $c) => !$c['passed']),
        );
        $detail = $failing ? implode(', ', $failing) : trim(($result['stderr'] ?? '') . ' ' . ($result['note'] ?? ''));
        $problems[] = "$what: expected accepted, got $verdict: " . substr($detail, 0, 400);
    }
    if (!$accepted && $verdict === 'accepted') {
        $problems[] = "$what: starter must not be accepted";
    }
    return $problems;
}
