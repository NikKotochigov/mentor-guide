# Решение: найди баги в корзине

Источники по отдельным ошибкам, все из документации React:
- мутация массива в стейте: [Updating Arrays in State](https://react.dev/learn/updating-arrays-in-state);
- `key={index}`: [Rendering Lists](https://react.dev/learn/rendering-lists#why-does-react-need-keys);
- устаревшее значение в `setTimeout`: [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates);
- подписка без cleanup: [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects#subscribing-to-events);
- новый объект в зависимостях эффекта: [Lifecycle of Reactive Effects](https://react.dev/learn/lifecycle-of-reactive-effects#removing-unnecessary-object-dependencies);
- `memo` ломается из-за новой функции в пропсах: [memo](https://react.dev/reference/react/memo).

```tsx
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

type Product = { id: string; name: string; price: number };
type CartItem = {
  id: string;
  productId: string;
  name: string;
  price: number;
  qty: number;
};

const PRODUCTS: Product[] = [
  { id: "p1", name: "Наушники", price: 4900 },
  { id: "p2", name: "Клавиатура", price: 3200 },
  { id: "p3", name: "Мышь", price: 1500 },
  { id: "p4", name: "Монитор", price: 8900 },
  { id: "p5", name: "USB-кабель", price: 400 },
  { id: "p6", name: "Коврик", price: 700 },
];

const INITIAL_CART: CartItem[] = [
  { id: "p1", productId: "p1", name: "Наушники", price: 4900, qty: 1 },
  { id: "p2", productId: "p2", name: "Клавиатура", price: 3200, qty: 1 },
];

const ProductCard = memo(function ProductCard({
  product,
  onAdd,
}: {
  product: Product;
  onAdd: (product: Product) => void;
}) {
  const renders = useRef(0);
  renders.current += 1;

  return (
    <div style={{ marginBottom: 8 }}>
      <span>
        {product.name} - {product.price} руб
      </span>{" "}
      <button onClick={() => onAdd(product)}>В корзину</button>{" "}
      <span>рендеров: {renders.current}</span>
    </div>
  );
});

function CartRow({
  item,
  onInc,
  onDelete,
}: {
  item: CartItem;
  onInc: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [note, setNote] = useState("");

  return (
    <li style={{ marginBottom: 8 }}>
      <div>
        {item.name} x{item.qty}{" "}
        <button onClick={() => onInc(item.id)}>+1</button>{" "}
        <button onClick={() => onDelete(item.id)}>Удалить</button>
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Заметка"
      />
    </li>
  );
}

function Total({ total }: { total: number }) {
  return <p>Итого: {total} руб</p>;
}

function WarehouseListener({ onEvent }: { onEvent: () => void }) {
  useEffect(() => {
    const handler = () => {
      console.log("warehouse");
      onEvent();
    };
    window.addEventListener("warehouse", handler);
    return () => window.removeEventListener("warehouse", handler);
  }, [onEvent]);

  return null;
}

export function App() {
  const [tab, setTab] = useState<"catalog" | "cart">("catalog");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>(INITIAL_CART);
  const [discount, setDiscount] = useState(false);
  const [toasts, setToasts] = useState(0);

  useEffect(() => {
    console.log("sync filters", query);
  }, [query]);

  const visible = PRODUCTS.filter((p) =>
    p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const addToCart = useCallback((product: Product) => {
    setCart((current) => {
      const existing = current.find((i) => i.productId === product.id);
      if (existing) {
        return current.map((i) =>
          i.productId === product.id ? { ...i, qty: i.qty + 1 } : i,
        );
      }
      return [
        ...current,
        {
          id: product.id,
          productId: product.id,
          name: product.name,
          price: product.price,
          qty: 1,
        },
      ];
    });
  }, []);

  function incQty(id: string) {
    setTimeout(() => {
      setCart((current) =>
        current.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i)),
      );
    }, 300);
  }

  function deleteItem(id: string) {
    setCart((current) => current.filter((i) => i.id !== id));
  }

  const notifyWarehouse = useCallback(() => {
    setToasts((n) => n + 1);
  }, []);

  const rawTotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const total = discount ? Math.round(rawTotal * 0.8) : rawTotal;
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>Магазин</h1>
      <p>
        <button
          onClick={() => setTab("catalog")}
          disabled={tab === "catalog"}
          style={{ marginRight: 8 }}
        >
          Каталог
        </button>
        <button
          onClick={() => setTab("cart")}
          disabled={tab === "cart"}
          style={{ marginRight: 8 }}
        >
          Корзина ({cartCount})
        </button>
        <span style={{ marginRight: 8 }}>Уведомления: {toasts}</span>
        <button
          onClick={() => window.dispatchEvent(new Event("warehouse"))}
        >
          Событие склада
        </button>
      </p>

      {tab === "cart" && <WarehouseListener onEvent={notifyWarehouse} />}

      {tab === "catalog" && (
        <div>
          <p>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск"
            />
          </p>
          {visible.map((p) => (
            <ProductCard key={p.id} product={p} onAdd={addToCart} />
          ))}
        </div>
      )}

      {tab === "cart" && (
        <div>
          <p>
            <button onClick={() => setDiscount((d) => !d)}>
              {discount ? "Убрать скидку" : "Скидка 20%"}
            </button>
          </p>
          <ul>
            {cart.map((item) => (
              <CartRow
                key={item.id}
                item={item}
                onInc={incQty}
                onDelete={deleteItem}
              />
            ))}
          </ul>
          <Total total={total} />
        </div>
      )}
    </div>
  );
}

export default App;
```

## Баги

1. **Добавление в корзину не обновляет экран.**
   Симптом: нажимаешь "В корзину" у "Мышь", счётчик в шапке остаётся 2.
   Причина: `cart.push` и `existing.qty += 1` меняют тот же массив, `setCart(cart)` получает старую ссылку. React сравнивает через `Object.is` и пропускает обновление.
   Исправление: создавать новый массив, лучше через `setCart((current) => ...)`.

2. **Счётчики рендеров на карточках растут при поиске.**
   Симптом: вводишь "м", у оставшихся "Мышь" и "Монитор" растёт "рендеров", хотя цена и имя те же.
   Причина: `ProductCard` обёрнут в `memo`, но в `onAdd` каждый раз уходит новая функция `() => addToCart(p)`. Для memo это новый проп, карточка рисуется заново.
   Исправление: один стабильный `useCallback` и `onAdd={addToCart}`. Внутри `setCart` тоже через актуальный `current`, иначе колбэк пришлось бы пересоздавать из-за `cart`.

3. **Лишние `sync filters` в консоли.**
   Симптом: переключил вкладку или просто вызвал рендер, в консоли снова `sync filters`, хотя поиск не менялся.
   Причина: `const filters = { query }` создаёт новый объект на каждый рендер, эффект считает, что зависимость изменилась.
   Исправление: зависеть от строки `query` или мемоизировать объект.

4. **Заметка переезжает на другой товар.**
   Симптом: написал заметку у "Наушники", удалил их, у "Клавиатура" оказывается тот же текст.
   Причина: у `CartRow` стоит `key={index}`. После удаления второго товара React оставляет компонент с ключом 0 и его `useState`, только подставляет новые пропсы.
   Исправление: `key={item.id}`.

5. **Два быстрых +1 дают плюс один.**
   Симптом: быстро нажал +1 два раза, после паузы количество выросло только на 1.
   Причина: в `setTimeout` вызывается `setCart(cart.map(...))` с `cart` из старого замыкания. Оба таймаута видят `qty: 1` и оба ставят `qty: 2`.
   Исправление: `setCart((current) => current.map(...))`. Задержку оставляем, она в условии.

6. **Событие склада срабатывает несколько раз.**
   Симптом: после нескольких заходов на вкладку корзины одно "Событие склада" даёт два и больше уведомления и столько же логов `warehouse`.
   Причина: `WarehouseListener` вешает обработчик и не снимает его при уходе со вкладки. Подписки копятся, а в Strict Mode это видно ещё быстрее.
   Исправление: вернуть `removeEventListener` из эффекта. Колбэк лучше сделать стабильным через `useCallback`, чтобы эффект не переподписывался зря.

## Вопросы для обсуждения

1. Почему после `push` иногда "кажется, что setState вызвали, но ничего не произошло"?

   Ответ: React не смотрит внутрь массива. Если ссылка та же, обновление отбрасывается. Мутация ещё и опасна тем, что старый стейт уже изменён, и потом могут поехать сравнения и memo.

2. Чем `key={index}` отличается от сброса стейта через `key` у целого экрана?

   Ответ: стабильный id говорит "это тот же ряд, перенеси его стейт вместе с товаром". Смена key у экрана, наоборот, намеренно уничтожает стейт. Здесь нужен первый случай. Индекс можно ставить только у списка, который не удаляют и не переставляют.

3. Почему в `setTimeout` и в `useCallback` для добавления в корзину нужна функция-обновление, а не `cart` из замыкания?

   Ответ: обработчик или таймаут может закрыть старый `cart`. Функция `current => ...` читает уже актуальный стейт в момент применения. Так два плюса не затирают друг друга, и колбэк добавления может быть стабильным для memo.

4. Что плохого в объекте `filters` в зависимостях, если эффект только логирует?

   Ответ: он запускается на каждый рендер родителя, даже когда `query` тот же. Если внутри появится запрос или `setState`, легко получить лишнюю нагрузку или цикл. В зависимость кладут примитив или мемоизируют объект.

**На что смотреть:** исправлены ли все шесть пунктов, а не только добавление в корзину; не убрал ли кандидат `memo` или задержку `+1` вместо настоящей правки; не оставил ли мутацию "чуть-чуть", например `qty += 1` у того же объекта внутри нового массива.
