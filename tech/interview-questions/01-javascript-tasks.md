# JavaScript: задачи

Условие и решение — кодом.

---

## 1. `this`: arrow vs function

```js
const myCat = {
  sound: "meow",
  say: () => console.log("say:", this?.sound),
  say2: function () {
    console.log("say2:", this.sound);
  },
};

// myCat.say();
// myCat.say2();

const { say, say2 } = myCat;

// say();
// say2();

class Cat {
  sound = "meow";

  say = () => console.log("Cat.say:", this.sound);

  say2() {
    console.log("Cat.say2:", this.sound);
  }
}

const myCat2 = new Cat();

// myCat2.say();
// myCat2.say2();

const { say: sayFromInstance, say2: say2FromInstance } = myCat2;

// sayFromInstance();
// say2FromInstance();
```

```js
// Решение
// Arrow НЕ имеет своего this — берёт из внешней области.
// Обычная function: this от способа вызова (obj.method() => this === obj).

const myCat = {
  sound: "meow",
  say: () => console.log("say:", this?.sound),
  say2: function () {
    console.log("say2:", this.sound);
  },
};

myCat.say(); // say: undefined
myCat.say2(); // say2: meow

const { say, say2 } = myCat;

say(); // undefined (или window/global) — у arrow this лексический
say2(); // TypeError в strict (this = undefined) / undefined в non-strict

class Cat {
  sound = "meow";

  // class field + arrow: создаётся НА ЭКЗЕМПЛЯРЕ при new Cat()
  // this замыкается на этот экземпляр навсегда (лексически)
  say = () => console.log("Cat.say:", this.sound);

  // обычный метод: лежит на Cat.prototype, своего this нет
  // this определяется в момент ВЫЗОВА
  say2() {
    console.log("Cat.say2:", this.sound);
  }
}

const myCat2 = new Cat();

// --- вызов через экземпляр ---
myCat2.say(); // Cat.say: meow  — arrow уже «привязан» к myCat2
myCat2.say2(); // Cat.say2: meow — вызов obj.method() ⇒ this === myCat2

// --- деструктуризация срывает контекст вызова ---
const { say: sayFromInstance, say2: say2FromInstance } = myCat2;

// sayFromInstance — это та же arrow-функция с экземпляра.
// У неё this НЕ от вызова: он зафиксирован при создании поля.
// Деструктуризация не меняет замыкание → this всё ещё myCat2.
sayFromInstance(); // Cat.say: meow

// say2FromInstance — это обычная function с прототипа.
// Вызов «голый»: say2FromInstance(), без obj. перед точкой.
// this больше не myCat2:
//   — modules / class body всегда strict → this === undefined → TypeError на this.sound
//   — в non-strict (редко) this === globalThis → sound undefined
say2FromInstance(); // TypeError (strict) / undefined (non-strict)

// Коротко:
//   say  = arrow field  → this «вшит» в экземпляр, отрыв от объекта безопасен
//   say2 = prototype method → this только от способа вызова; деструктуризация ломает this
//
// Зачем arrow-поля в классах: колбэки (onClick={this.say}, setTimeout(this.say))
// без .bind(this). Минус: метод не на прототипе — копия на каждом экземпляре.
```

---

## 2. Promise chain: then / catch / finally

```js
const run = () =>
  Promise.resolve(1)
    .then((x) => x + 1)
    .then((x) => {
      throw x;
    })
    .then((x) => console.log(x))
    .catch((err) => {
      console.log(err);
      return 10;
    })
    .finally((res) => console.log(res))
    .then((x) => Promise.resolve(1))
    .catch((err) => console.log(err))
    .then((x) => console.log(x));

// run();
```

```js
// Решение
// В консоль: 2 → undefined → 1
//
// 1) Promise.resolve(1)          → fulfilled(1)
// 2) .then(x => x + 1)           → fulfilled(2)
// 3) .then(x => { throw x })     → rejected(2)  — throw / return rejected промиса
// 4) .then(x => console.log(x))  → ПРОПУСК: after rejection вызываются только catch/onRejected
// 5) .catch(err => { log(err); return 10 })
//      → console: 2
//      → return из catch снова делает звено fulfilled(10)
// 6) .finally(cb)
//      → finally ВСЕГДА вызывается (и после fulfill, и после reject)
//      → колбэк finally НЕ получает значение промиса (аргумент = undefined)
//      → console: undefined
//      → наружу finally пропускает предыдущий результат: всё ещё fulfilled(10)
//        (если бы finally бросил ошибку / вернул rejected — перебил бы цепочку)
// 7) .then(x => Promise.resolve(1))
//      → x === 10
//      → вернули промис → «разворачивается» до fulfilled(1)
// 8) .catch(...)                 → ПРОПУСК: ошибки нет
// 9) .then(x => console.log(x))  → console: 1

const run = () =>
  Promise.resolve(1)
    .then((x) => x + 1) // 2
    .then((x) => {
      throw x;
    }) // rejection(2)
    .then((x) => console.log(x)) // skip
    .catch((err) => {
      console.log(err); // 2
      return 10; // снова fulfilled(10)
    })
    .finally((res) => console.log(res)) // res === undefined; значение 10 сохраняется
    .then((x) => Promise.resolve(1)) // x === 10 → дальше 1
    .catch((err) => console.log(err)) // skip
    .then((x) => console.log(x)); // 1

run();
```

---

## 3. `reduce` — своя реализация

```js
/*
Реализовать reduce(arr, callback, initialValue?).

Поведение как у Array.prototype.reduce:
- с initialValue — acc стартует с него, обход с 0
- без initialValue — acc = arr[0], обход с 1

callback(acc, item, index, arr)
*/

function reduce(arr, callback, initialValue) {
  // TODO
}

// reduce([1, 2, 3, 4], (acc, n) => acc + n, 0)  → 10
// reduce([1, 2, 3, 4], (acc, n) => acc * n)     → 24
```

```js
// Решение
// arguments.length — отличить «initialValue не передали» от «передали undefined».

function reduce(arr, callback, initialValue) {
  const hasInitial = arguments.length >= 3;

  let acc = hasInitial ? initialValue : arr[0];
  let start = hasInitial ? 0 : 1;

  for (let i = start; i < arr.length; i++) {
    acc = callback(acc, arr[i], i, arr);
  }

  return acc;
}

reduce([1, 2, 3, 4], (acc, n) => acc + n, 0); // 10
reduce([1, 2, 3, 4], (acc, n) => acc * n); // 24 (acc = arr[0])
```

---

## 4. `runner`: очередь async-задач

```js
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let chain = Promise.resolve();

function runner(task) {
  chain = chain.then(() => task());
  return chain;
}

function main() {
  const t1 = async () => {
    await delay(10);
    console.log("t1");
  };

  const t2 = async () => {
    await delay(5);
    console.log("t2");
  };

  const t3 = async () => {
    await delay(15);
    console.log("t3");
  };

  runner(t1);
  runner(t2);
  runner(t3);
}

// main();
// Что выведется в консоль, в каком порядке и почему?
```

```js
// Решение
// В консоль по порядку: t1, t2, t3.
// Примерно на 10 мс, затем на 15 мс (10 + 5), затем на 30 мс (10 + 5 + 15).
//
// Прямой вызов t1(); t2(); t3(); стартует три таймера сразу.
// Короткая задержка заканчивается раньше: t2, t1, t3 (около 5, 10 и 15 мс).
// runner так не делает. Следующая задача не начинается, пока предыдущая не завершилась.

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Promise.resolve() без аргумента - уже fulfilled промис со значением undefined.
// Пустая стартовая точка, как let sum = 0 перед сложением.
// Без неё у первого вызова не было бы промиса, на котором можно вызвать .then.
let chain = Promise.resolve();

function runner(task) {
  // .then регистрирует колбэк синхронно и сразу возвращает новый pending-промис.
  // Колбэк следующего звена вызовут только когда текущий промис станет fulfilled.
  // task() у async-функции возвращает промис. Если колбэк .then вернул промис,
  // звено ждёт его: следующий колбэк не стартует, пока task() не завершится.
  chain = chain.then(() => task());
  return chain;
}

function main() {
  const t1 = async () => {
    await delay(10);
    console.log("t1");
  };

  const t2 = async () => {
    await delay(5);
    console.log("t2");
  };

  const t3 = async () => {
    await delay(15);
    console.log("t3");
  };

  // Три вызова runner идут синхронно и только собирают цепочку. Задачи ещё не бегут.
  //   P0 = Promise.resolve()   уже fulfilled
  //   P1 = P0.then(cb1)        cb1 вызывает t1
  //   P2 = P1.then(cb2)        cb2 вызывает t2
  //   P3 = P2.then(cb3)        cb3 вызывает t3
  //
  // P0 уже fulfilled, поэтому cb1 сразу попадает в очередь микрозадач.
  // Внутри runner он не выполняется: микрозадачи стартуют, когда стек опустеет.
  // cb2 ждёт pending P1, cb3 ждёт pending P2. В очереди их ещё нет.
  //
  // 1. main() возвращается. Микрозадача cb1 запускает t1.
  //    t1 ставит таймер на 10 мс и останавливается на await. Таймеры t2 и t3 ещё не созданы.
  // 2. Через ~10 мс таймер (макрозадача) будит t1. В консоль идёт "t1", P1 становится fulfilled.
  //    Тогда микрозадачей запускается cb2: стартует t2, и только сейчас ставится таймер на 5 мс.
  // 3. Через ещё ~5 мс (всего ~15 мс) t2 пишет "t2". Затем cb3 стартует t3, таймер на 15 мс.
  // 4. Через ещё ~15 мс (всего ~30 мс) t3 пишет "t3".
  runner(t1);
  runner(t2);
  runner(t3);
}

main();
```

```js
// Follow-up: тот же runner на async/await
// Порядок в консоли тот же: t1, затем t2, затем t3.
//
// prev сохраняем до присваивания: ждать нужно прошлое звено,
// а не промис, который создаём прямо сейчас.
// После присваивания имя chain указывает уже на новый промис.
// Если функция сначала уступит управление и только потом прочитает chain,
// она будет ждать сама себя и не завершится:
//   chain = (async () => {
//     await Promise.resolve();
//     await chain; // это уже новый промис, зависание
//     await task();
//   })();

let chain = Promise.resolve();

function runner(task) {
  const prev = chain;
  chain = (async () => {
    await prev;
    await task();
  })();
  return chain;
}
```

```js
// Follow-up: reject в одной задаче обрывает очередь
// Если task() переходит в rejected, промис этого звена тоже rejected.
// Дальнейшие .then(onFulfilled) не вызываются, хвост очереди не запустится.
// Непойманный reject может всплыть как unhandled rejection.
//
// Чтобы следующие задачи выполнились, поймай ошибку на звене и не бросай её снова.
// catch без throw возвращает fulfilled-промис, и цепочка идёт дальше.

let chain = Promise.resolve();

function runner(task) {
  chain = chain.then(() => task()).catch((err) => {
    console.error(err);
  });
  return chain;
}
```

---

## 5. `reduce`: слияние объектов

```js
const data = Array.from({ length: 2000 }, (_, i) => ({
  [`key${i}`]: i,
}));
// { key0: 0 }, { key1: 1 }, ..., { key1999: 1999 }

// Ускорь этот код и объясни, почему он медленный.
const merged = data.reduce((acc, item) => ({ ...acc, ...item }), {});
```

```js
// Решение
// { ...acc, ...item } на каждом шаге создаёт новый объект и копирует в него
// все свойства, которые уже лежат в acc.
// Для n = 2000 это 0 + 1 + 2 + ... + 1999 = 1999 * 2000 / 2 = 1999000 копий
// накопленных свойств, около n^2 / 2. Плюс 2000 промежуточных объектов,
// которые сразу становятся мусором.
// Время O(n^2), и сборщик мусора получает пачку короткоживущих объектов.
//
// Быстрее, O(n): мутировать один объект, созданный локально как начальное значение.
// На каждом шаге копируются только свойства текущего item (здесь одно).
// Всего n записей и один объект.

const data = Array.from({ length: 2000 }, (_, i) => ({
  [`key${i}`]: i,
}));

const merged = data.reduce((acc, item) => Object.assign(acc, item), {});

// То же без reduce:
const mergedLoop = {};
for (const item of data) {
  Object.assign(mergedLoop, item);
}

// Мутация acc здесь безопасна.
// {} создан локально, внутри вычисления, и до reduce его никто снаружи не держит.
// Иммутабельность нужна для общего состояния, которое читают снаружи.
// Пример: state в React. Там нужен новый объект, иначе ссылка не изменится.
// Локальный аккумулятор никто снаружи не наблюдает, копия на каждом шаге не нужна.
//
// Object.assign(target, ...sources) мутирует target и возвращает его.
// Копирует собственные перечисляемые свойства sources. Копия поверхностная.
// Набор свойств тот же, что у { ...acc, ...item }, но объект один на весь проход.
//
// Ловушка: Object.assign({}, ...data) выглядит короче.
// Распаковка очень большого массива в аргументы функции может бросить
// "Maximum call stack size exceeded". Порог зависит от движка:
// на 2000 элементах вызов обычно проходит, на сотнях тысяч уже падает.
// Для длинного data надёжнее цикл или reduce по одному item.
```
