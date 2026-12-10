import { useState } from "react";
import { apiRequest } from "../api/apiRequest";

export function useTodos(userId, zugang) {
  const [todos, setTodos] = useState([]);

  async function loadTodos(id = userId, token = zugang) {
    if (!id) {
      setTodos([]);
      return;
    }

    const data = await apiRequest(
      `http://localhost:3001/users/${id}/todos`,
      {},
      token
    );

    setTodos(data);
  }

  async function addTodo({ title, categoryId }) {
    const newTodo = await apiRequest(
      `http://localhost:3001/users/${userId}/todos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, categoryId }),
      },
      zugang
    );

    setTodos((current) => [...current, newTodo]);
  }

  async function updateTodo(todo) {
    const savedTodo = await apiRequest(
      `http://localhost:3001/users/${userId}/todos/${todo.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: todo.title,
          categoryId: todo.categoryId,
          completed: todo.completed,
        }),
      },
      zugang
    );

    setTodos((current) =>
      current.map((item) => (item.id === savedTodo.id ? savedTodo : item))
    );
  }

  async function toggleTodo(id) {
    const updatedTodo = await apiRequest(
      `http://localhost:3001/users/${userId}/todos/${id}`,
      { method: "PATCH" },
      zugang
    );

    setTodos((current) =>
      current.map((item) =>
        item.id === updatedTodo.id ? updatedTodo : item
      )
    );
  }

  async function deleteTodo(id) {
    await apiRequest(
      `http://localhost:3001/users/${userId}/todos/${id}`,
      { method: "DELETE" },
      zugang
    );

    setTodos((current) => current.filter((todo) => todo.id !== id));
  }

  return { todos, loadTodos, addTodo, updateTodo, toggleTodo, deleteTodo };
}