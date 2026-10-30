// Temporary stand-in for screens you haven't built yet. Delete it when none are left.
export default function Placeholder({ title, todo }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="todo">TODO: {todo}</p>
    </>
  );
}
