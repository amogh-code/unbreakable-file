// Reads sets from stdin (k, n, size, k*size data bytes, (n-k)*size of our extra bytes), makes the extra
// pieces with klauspost/reedsolomon, compares, then rebuilds the file from our last k pieces.
package main

import ("bufio"; "bytes"; "encoding/binary"; "fmt"; "io"; "os"; "github.com/klauspost/reedsolomon")

func main() {
	in := bufio.NewReaderSize(os.Stdin, 1<<20); sets, same, back := 0, 0, 0
	for {
		var h [3]uint32
		if binary.Read(in, binary.LittleEndian, &h) != nil { break }
		k, n, size := int(h[0]), int(h[1]), int(h[2]); ours := make([][]byte, n); theirs := make([][]byte, n)
		for i := range ours { ours[i] = make([]byte, size); if _, e := io.ReadFull(in, ours[i]); e != nil { panic(e) }; theirs[i] = make([]byte, size); if i < k { copy(theirs[i], ours[i]) } }
		enc, e := reedsolomon.New(k, n-k); if e != nil { panic(e) }
		if e := enc.Encode(theirs); e != nil { panic(e) }
		sets++; ok := true; for i := range ours { ok = ok && bytes.Equal(ours[i], theirs[i]) }; if ok { same++ }
		left := make([][]byte, n); for i := n - k; i < n; i++ { left[i] = append([]byte{}, ours[i]...) }
		if e := enc.Reconstruct(left); e != nil { panic(e) }
		ok = true; for i := 0; i < k; i++ { ok = ok && bytes.Equal(left[i], theirs[i]) }; if ok { back++ }
	}
	fmt.Printf("{\"sets\":%d,\"same\":%d,\"rebuilt\":%d}\n", sets, same, back)
}
